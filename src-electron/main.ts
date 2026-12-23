import path from 'node:path';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { app, BrowserWindow, ipcMain, Menu, net, protocol, session, shell, webContents } from 'electron';
import { configureNimiElectronAppHostProfile } from '@nimiplatform/kit/shell/electron/host-profile';
import {
  isNimiOpenScienceApiPath,
  OpenScienceBackend,
} from './backend.js';
import {
  deleteHeaderCaseInsensitive,
  OPENSCIENCE_PROXY_AUTH_HEADER,
  shouldAuthorizeElectronProxyRequest,
} from './openscience-proxy.js';
import { OpenScienceResearchCompanion } from './research-companion.js';

declare const __NIMI_ELECTRON_PRODUCTION__: boolean;

try {
  configureNimiElectronAppHostProfile(app);
} catch (error) {
  process.stderr.write(`[nimi-app-host-profile] ${error instanceof Error ? error.message : String(error)}\n`);
  app.exit(78);
  throw error;
}

const {
  createNimiElectronAppChromeHost,
  isAllowedElectronRendererUrl,
  NIMI_ELECTRON_APP_ASSET_PROTOCOL_REGISTRATION,
  registerNimiElectronAppBridge,
} = await import('@nimiplatform/kit/shell/electron/main');

const APP_ID = 'io.github.nimiplatform.openscience';
const NATIVE_BUNDLE_IDENTIFIER = 'ai.nimi.apps.io.github.nimiplatform.openscience';
const IS_PRODUCTION_BUNDLE = typeof __NIMI_ELECTRON_PRODUCTION__ !== 'undefined'
  && __NIMI_ELECTRON_PRODUCTION__;
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(currentDir, '..');
const appIconPath = path.join(
  currentDir,
  process.platform === 'win32'
    ? 'app-icon.ico'
    : process.platform === 'darwin'
      ? 'app-icon-macos.png'
      : 'app-icon.png',
);
if (IS_PRODUCTION_BUNDLE && !existsSync(appIconPath)) {
  throw new Error('Packaged App icon is missing.');
}
const windowIcon = existsSync(appIconPath) ? appIconPath : undefined;
const preloadPath = path.join(currentDir, 'preload.cjs');
const productionRendererUrl = 'https://openscience.invalid/';
const developmentRendererUrl = readDevelopmentRendererUrl();
const rendererUrl = developmentRendererUrl || productionRendererUrl;
const allowedRendererUrls = [rendererUrl];

let resettingRenderer = false;
let quitting = false;
let shutdownCompleted = false;
let backend: OpenScienceBackend | undefined;
let researchCompanion: OpenScienceResearchCompanion | undefined;
let bridgeSessionEpoch = 0;
const allowedWebContentsIds = new Set<number>();

app.setName('OpenScience');
if (process.platform === 'win32') {
  app.setAppUserModelId(IS_PRODUCTION_BUNDLE ? NATIVE_BUNDLE_IDENTIFIER : `ai.nimi.dev.apps.${APP_ID}`);
}

const chromeHost = createNimiElectronAppChromeHost({
  metadata: { name: 'OpenScience', version: '2.0.156' },
  allowedRendererUrls,
  app,
  titleBarStyle: 'native',
  menu: {
    buildFromTemplate: (template) => Menu.buildFromTemplate(template as Electron.MenuItemConstructorOptions[]),
    setApplicationMenu: (menu) => Menu.setApplicationMenu(menu as Electron.Menu | null),
  },
});

protocol.registerSchemesAsPrivileged([
  NIMI_ELECTRON_APP_ASSET_PROTOCOL_REGISTRATION,
]);

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function safeParseUrl(rawUrl: string): URL | null {
  try {
    return new URL(rawUrl);
  } catch {
    return null;
  }
}

function jsonApiResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "sandbox; default-src 'none'",
      'x-content-type-options': 'nosniff',
    },
  });
}

async function handleNimiOpenScienceApi(pathname: string, request: Request): Promise<Response> {
  if (!backend) {
    return jsonApiResponse({ ok: false, error: 'Embedded OpenScience server is not running.' }, 503);
  }

  try {
    if (pathname === '/api/nimi-openscience/runtime-info' && request.method === 'GET') {
      const info = await backend.waitForReady();
      return jsonApiResponse({
        ok: true,
        appUrl: info.appUrl,
        origin: info.origin,
        port: info.port,
        version: info.version,
        workspaceDir: info.workspaceDir,
        dataDir: info.dataDir,
      });
    }

    if (pathname === '/api/nimi-openscience/workspace-snapshot' && request.method === 'GET') {
      const snapshot = await backend.getWorkspaceSnapshot(request.signal);
      return jsonApiResponse({ ok: true, ...snapshot });
    }

    if (pathname === '/api/nimi-openscience/experiments/create' && request.method === 'POST') {
      const body = (await request.json()) as {
        name?: unknown;
        config?: unknown;
      } | null;
      if (typeof body?.name !== 'string' || !body.name.trim()) {
        return jsonApiResponse({ ok: false, error: 'A valid experiment run name is required.' }, 400);
      }
      const config = body.config && typeof body.config === 'object' && !Array.isArray(body.config)
        ? (body.config as Record<string, unknown>)
        : undefined;
      const created = await backend.createExperimentRun({ name: body.name, config }, request.signal);
      return jsonApiResponse({ ok: true, created });
    }

    if (pathname === '/api/nimi-openscience/open-workspace-dir' && request.method === 'POST') {
      await shell.openPath(backend.getWorkspaceDir());
      return jsonApiResponse({ ok: true, workspaceDir: backend.getWorkspaceDir() });
    }

    return jsonApiResponse({ ok: false, error: 'Unknown OpenScience host API endpoint.' }, 404);
  } catch (error) {
    return jsonApiResponse(
      { ok: false, error: error instanceof Error ? error.message : 'OpenScience host API request failed.' },
      400,
    );
  }
}

void app.whenReady().then(async () => {
  if (process.platform === 'darwin' && !IS_PRODUCTION_BUNDLE && windowIcon) {
    app.dock?.setIcon(windowIcon);
  }

  const renderer = new URL(rendererUrl);
  backend = new OpenScienceBackend({
    appRoot,
    userDataDir: app.getPath('userData'),
    packaged: IS_PRODUCTION_BUNDLE,
  });
  void backend.waitForReady().then(
    (info) => {
      process.stdout.write(
        `[openscience-server] Ready v${info.version} on ${info.origin} (pid=${info.pid}, workspace=${info.workspaceDir})\n`,
      );
    },
    (error: unknown) => {
      process.stderr.write(`[openscience-server] ${error instanceof Error ? error.message : String(error)}\n`);
    },
  );

  const registeredBridge = registerNimiElectronAppBridge({
    chromeHost,
    appId: APP_ID,
    allowedRendererUrls,
    assetMediaPlatform: { protocol, webRequest: session.defaultSession.webRequest, webContents },
    ipcMain,
    localAiBridge: { enabled: true },
    onSessionReady: (services) => {
      const epoch = ++bridgeSessionEpoch;
      researchCompanion?.stop();
      if (!backend) return;

      const nextCompanion = new OpenScienceResearchCompanion(services.integration, backend);
      researchCompanion = nextCompanion;
      void nextCompanion.serve().catch((error: unknown) => {
        process.stderr.write(
          `[openscience-research-companion] ${error instanceof Error ? error.message : 'Unavailable'}\n`,
        );
      });

      const activeBackend = backend;
      const aiBridge = registeredBridge.localAiBridge;
      if (aiBridge) {
        void aiBridge.waitForLocalAiBridgeEnv().then(
          (env) => {
            if (epoch !== bridgeSessionEpoch) return;
            return activeBackend.bindNimiLocalAiBridge(env);
          },
          () => undefined,
        ).catch((error: unknown) => {
          process.stderr.write(
            `[openscience-ai-bridge] ${error instanceof Error ? error.message : 'Unavailable'}\n`,
          );
        });
      }
    },
    onSessionInvalidated: () => {
      bridgeSessionEpoch += 1;
      researchCompanion?.stop();
      researchCompanion = undefined;
      void backend?.bindNimiLocalAiBridge(null).catch(() => undefined);
      resetAccountScopedRenderer();
    },
  });

  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['http://127.0.0.1/*', 'ws://127.0.0.1/*'] },
    (details, callback) => {
      const proxyAuth = backend?.getProxyAuthConfig();
      const parsed = safeParseUrl(details.url);
      if (!proxyAuth || !parsed || parsed.host.toLowerCase() !== proxyAuth.host.toLowerCase()) {
        callback({ requestHeaders: details.requestHeaders });
        return;
      }

      const requestHeaders = { ...details.requestHeaders };
      deleteHeaderCaseInsensitive(requestHeaders, OPENSCIENCE_PROXY_AUTH_HEADER);

      const authorized = shouldAuthorizeElectronProxyRequest(
        {
          url: details.url,
          method: details.method,
          resourceType: details.resourceType,
          webContentsId: details.webContentsId,
          initiatorOrigin: details.initiatorOrigin,
          requestHeaders,
        },
        {
          proxyHost: proxyAuth.host,
          proxyOrigin: proxyAuth.origin,
          rendererOrigin: renderer.origin,
          allowedWebContentsIds,
        },
      );

      if (!authorized) {
        callback({ cancel: true });
        return;
      }

      requestHeaders[proxyAuth.headerName] = proxyAuth.token;
      callback({ requestHeaders });
    },
  );

  protocol.handle(renderer.protocol.slice(0, -1), async (request) => {
    const url = new URL(request.url);

    if (developmentRendererUrl && backend?.getHost() && url.host === backend.getHost()) {
      const proxyAuth = backend.getProxyAuthConfig();
      if (!proxyAuth) {
        return new Response(null, { status: 503 });
      }
      const reqOrigin = request.headers.get('origin');
      if (reqOrigin && reqOrigin !== proxyAuth.origin) {
        return new Response(null, { status: 403 });
      }
      if (request.headers.get('sec-fetch-site') === 'cross-site') {
        const isControlledIframeNav =
          request.method === 'GET'
          && request.headers.get('sec-fetch-mode') === 'navigate'
          && request.headers.get('sec-fetch-dest') === 'iframe';
        if (!isControlledIframeNav) {
          return new Response(null, { status: 403 });
        }
      }
      const headers = new Headers(request.headers);
      headers.delete(OPENSCIENCE_PROXY_AUTH_HEADER);
      headers.set(proxyAuth.headerName, proxyAuth.token);
      const hasBody = request.method !== 'GET' && request.method !== 'HEAD' && request.body !== null;
      return net.fetch(
        request.url,
        {
          method: request.method,
          headers,
          ...(hasBody ? { body: request.body, duplex: 'half' } : {}),
          redirect: 'manual',
          bypassCustomProtocolHandlers: true,
        } as Parameters<typeof net.fetch>[1],
      );
    }

    if (url.host !== renderer.host) {
      return new Response(null, { status: 403 });
    }

    const origin = request.headers.get('origin');
    const isCrossSite = (origin && origin !== renderer.origin)
      || request.headers.get('sec-fetch-site') === 'cross-site';

    if (isNimiOpenScienceApiPath(url.pathname)) {
      if (isCrossSite) {
        return new Response(null, { status: 403 });
      }
      return handleNimiOpenScienceApi(url.pathname, request);
    }

    if (developmentRendererUrl) {
      return net.fetch(request, { bypassCustomProtocolHandlers: true });
    }

    const baseDir = path.join(appRoot, 'dist', 'renderer');
    let requestedPath: string;
    try {
      requestedPath = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (requestedPath.includes('\0')) {
      return new Response(null, { status: 400 });
    }
    const resolvedFile = path.resolve(baseDir, `.${requestedPath}`);
    const normalizedBase = path.resolve(baseDir);
    const within = process.platform === 'win32'
      ? resolvedFile.toLowerCase().startsWith(`${normalizedBase.toLowerCase()}${path.sep}`)
      : resolvedFile.startsWith(`${normalizedBase}${path.sep}`);
    if (within && existsSync(resolvedFile) && statSync(resolvedFile).isFile()) {
      return net.fetch(pathToFileURL(resolvedFile).href);
    }
    return new Response(null, { status: 404 });
  });

  await createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !resettingRenderer && BrowserWindow.getAllWindows().length === 0) {
    app.quit();
  }
});

app.on('before-quit', (event) => {
  quitting = true;
  researchCompanion?.stop();
  researchCompanion = undefined;
  const activeBackend = backend;
  if (!activeBackend || shutdownCompleted) {
    return;
  }
  event.preventDefault();
  backend = undefined;
  void activeBackend.stop().finally(() => {
    shutdownCompleted = true;
    app.exit(0);
  });
});

function resetAccountScopedRenderer(): void {
  const windows = BrowserWindow.getAllWindows();
  if (quitting || windows.length === 0) {
    return;
  }
  resettingRenderer = true;
  try {
    for (const win of windows) {
      win.destroy();
    }
    void createMainWindow().catch((error: unknown) => {
      process.stderr.write(`[nimi-app-session-reset] ${error instanceof Error ? error.message : String(error)}\n`);
    });
  } finally {
    resettingRenderer = false;
  }
}

async function createMainWindow(): Promise<void> {
  const renderer = new URL(rendererUrl);
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 720,
    minHeight: 560,
    title: 'OpenScience',
    icon: windowIcon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const wcId = win.webContents.id;
  allowedWebContentsIds.add(wcId);
  win.webContents.once('destroyed', () => {
    allowedWebContentsIds.delete(wcId);
  });

  chromeHost.bindWindow(win);

  win.webContents.setWindowOpenHandler(({ url }) => {
    const parsed = safeParseUrl(url);
    const backendOrigin = backend?.getOrigin();
    if (parsed && backendOrigin && parsed.origin === backendOrigin) {
      const serializedUrl = JSON.stringify(parsed.toString());
      void win.webContents
        .executeJavaScript(
          `window.dispatchEvent(new CustomEvent('nimi-openscience:navigate', { detail: { url: ${serializedUrl} } }));`,
        )
        .catch(() => undefined);
      return { action: 'deny' };
    }
    if (parsed && parsed.origin !== renderer.origin && isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    const parsed = safeParseUrl(url);
    if (
      !parsed
      || !isAllowedElectronRendererUrl(url, allowedRendererUrls)
      || isNimiOpenScienceApiPath(parsed.pathname)
    ) {
      event.preventDefault();
      if (parsed && parsed.origin !== renderer.origin && isSafeExternalUrl(url)) {
        void shell.openExternal(url);
      }
    }
  });

  win.webContents.on('will-frame-navigate', (event) => {
    if (event.isMainFrame || event.url === 'about:blank') {
      return;
    }
    const parsed = safeParseUrl(event.url);
    if (!parsed) {
      event.preventDefault();
      return;
    }
    const backendOrigin = backend?.getOrigin();
    const isEmbeddedOpenScience = Boolean(backendOrigin && parsed.origin === backendOrigin);
    if (!isEmbeddedOpenScience) {
      event.preventDefault();
      if (parsed.origin !== renderer.origin && isSafeExternalUrl(event.url)) {
        void shell.openExternal(event.url);
      }
    }
  });

  try {
    await win.loadURL(rendererUrl);
  } catch (error) {
    if (!win.isDestroyed()) {
      throw error;
    }
  }
}

function readDevelopmentRendererUrl(): string {
  const flag = '--nimi-dev-renderer-url';
  const prefix = '--nimi-dev-renderer-url=';
  const hasDevelopmentRendererArgument = process.argv.some((value) => value === flag || value.startsWith(prefix));
  if (IS_PRODUCTION_BUNDLE && hasDevelopmentRendererArgument) {
    throw new Error('The production Electron bundle rejects --nimi-dev-renderer-url.');
  }
  if (process.argv.includes(flag)) {
    throw new Error('Nimi development renderer URL is missing.');
  }
  const values = process.argv.filter((value) => value.startsWith(prefix));
  if (values.length === 0) {
    return '';
  }
  if (values.length !== 1) {
    throw new Error('Nimi development renderer URL must be singular.');
  }
  const selected = values[0];
  if (!selected) {
    throw new Error('Nimi development renderer URL is missing.');
  }
  const raw = selected.slice(prefix.length);
  const parsed = new URL(raw);
  if (
    parsed.protocol !== 'http:'
    || !['127.0.0.1', 'localhost', '[::1]', '::1'].includes(parsed.hostname.toLowerCase())
    || !parsed.port
    || parsed.username
    || parsed.password
    || (parsed.pathname !== '/' && parsed.pathname !== '')
    || parsed.search
    || parsed.hash
  ) {
    throw new Error('Nimi development renderer URL must be exact loopback.');
  }
  return parsed.origin;
}
