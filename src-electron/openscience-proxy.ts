import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import http, { type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';

export const OPENSCIENCE_PROXY_AUTH_HEADER = 'x-nimi-openscience-proxy-auth';

export interface OpenScienceAuthProxyOptions {
  readonly upstreamHost: string;
  readonly upstreamPort: number;
  readonly upstreamAuthToken: string;
  readonly proxyAuthToken?: string;
}

export interface OpenScienceAuthProxyInfo {
  readonly port: number;
  readonly host: string;
  readonly origin: string;
  readonly proxyAuthToken: string;
}

export interface ElectronProxyRequestContext {
  readonly url: string;
  readonly method: string;
  readonly resourceType?: string;
  readonly webContentsId?: number;
  readonly initiatorOrigin?: string;
  readonly requestHeaders: Record<string, string>;
}

export function getHeaderCaseInsensitive(headers: Record<string, string>, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) {
      return value;
    }
  }
  return undefined;
}

export function deleteHeaderCaseInsensitive(headers: Record<string, string>, name: string): void {
  const lower = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) {
      delete headers[key];
    }
  }
}

export function shouldAuthorizeElectronProxyRequest(
  details: ElectronProxyRequestContext,
  policy: {
    readonly proxyHost: string;
    readonly proxyOrigin: string;
    readonly rendererOrigin: string;
    readonly allowedWebContentsIds: ReadonlySet<number>;
  },
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(details.url);
  } catch {
    return false;
  }
  if (
    (parsed.protocol !== 'http:' && parsed.protocol !== 'ws:')
    || parsed.host.toLowerCase() !== policy.proxyHost.toLowerCase()
  ) {
    return false;
  }

  const originHeader = getHeaderCaseInsensitive(details.requestHeaders, 'origin');
  if (originHeader !== undefined && originHeader !== policy.proxyOrigin) {
    return false;
  }

  const method = (details.method || 'GET').toUpperCase();
  const isSubFrameNavigation = details.resourceType === 'subFrame' && method === 'GET';
  const fetchSite = getHeaderCaseInsensitive(details.requestHeaders, 'sec-fetch-site')?.toLowerCase();
  if (fetchSite === 'cross-site' && !isSubFrameNavigation) {
    return false;
  }

  if (typeof details.webContentsId === 'number' && details.webContentsId >= 0) {
    if (!policy.allowedWebContentsIds.has(details.webContentsId)) {
      return false;
    }
    if (details.initiatorOrigin === policy.proxyOrigin) {
      return true;
    }
    if (details.initiatorOrigin === undefined && originHeader === policy.proxyOrigin) {
      return true;
    }
    if (
      isSubFrameNavigation
      && (details.initiatorOrigin === policy.rendererOrigin || details.initiatorOrigin === undefined)
    ) {
      return true;
    }
    return false;
  }

  if (details.initiatorOrigin === policy.proxyOrigin) {
    return true;
  }
  return false;
}

export function timingSafeTokenEqual(provided: string, expected: string): boolean {
  const digestA = createHash('sha256').update(provided, 'utf8').digest();
  const digestB = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(digestA, digestB);
}

function getSingleHeader(headers: IncomingHttpHeaders, name: string): string | null | 'duplicate' {
  const raw = headers[name.toLowerCase()];
  if (raw === undefined) {
    return null;
  }
  if (Array.isArray(raw)) {
    return raw.length === 1 ? (raw[0] ?? null) : 'duplicate';
  }
  return raw;
}

export function validateProxyHostHeader(
  rawHost: string | string[] | undefined,
  expectedHost: string,
): boolean {
  if (typeof rawHost !== 'string') {
    return false;
  }
  return rawHost.trim().toLowerCase() === expectedHost.toLowerCase();
}

export function validateProxyOriginAndFetchMetadata(
  req: Pick<IncomingMessage, 'headers' | 'method'>,
  expectedOrigin: string,
  isUpgrade: boolean,
): boolean {
  const origin = getSingleHeader(req.headers, 'origin');
  if (origin === 'duplicate') {
    return false;
  }
  if (origin !== null && origin !== expectedOrigin) {
    return false;
  }

  const fetchSiteRaw = getSingleHeader(req.headers, 'sec-fetch-site');
  if (fetchSiteRaw === 'duplicate') {
    return false;
  }
  const fetchSite = fetchSiteRaw?.toLowerCase() ?? null;

  if (isUpgrade) {
    if (fetchSite === 'cross-site' || fetchSite === 'same-site') {
      return false;
    }
    return true;
  }

  if (fetchSite === 'cross-site') {
    const fetchMode = getSingleHeader(req.headers, 'sec-fetch-mode');
    const fetchDest = getSingleHeader(req.headers, 'sec-fetch-dest');
    return (req.method || 'GET').toUpperCase() === 'GET'
      && typeof fetchMode === 'string'
      && fetchMode.toLowerCase() === 'navigate'
      && typeof fetchDest === 'string'
      && fetchDest.toLowerCase() === 'iframe';
  }

  return true;
}

function rewriteOriginPrefix(value: string, fromOrigin: string, toOrigin: string): string {
  if (value === fromOrigin) {
    return toOrigin;
  }
  if (value.startsWith(`${fromOrigin}/`) || value.startsWith(`${fromOrigin}?`) || value.startsWith(`${fromOrigin}#`)) {
    return `${toOrigin}${value.slice(fromOrigin.length)}`;
  }
  return value;
}

function sendJsonError(res: ServerResponse, statusCode: number, message: string): void {
  if (res.headersSent) {
    res.end();
    return;
  }
  const payload = JSON.stringify({ ok: false, error: message });
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(Buffer.byteLength(payload)),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(payload);
}

function rejectUpgradeSocket(socket: Duplex, statusCode: number, reason: string): void {
  try {
    if (!socket.destroyed) {
      socket.write(
        `HTTP/1.1 ${statusCode} ${reason}\r\n`
        + 'Content-Length: 0\r\n'
        + 'Connection: close\r\n'
        + 'Cache-Control: no-store\r\n'
        + '\r\n',
      );
      socket.destroy();
    }
  } catch {
    socket.destroy();
  }
}

export class OpenScienceAuthProxy {
  private readonly upstreamHost: string;
  private readonly upstreamPort: number;
  private readonly upstreamAuthToken: string;
  private readonly proxyAuthToken: string;
  private server?: http.Server;
  private proxyPort = 0;
  private proxyHost = '';
  private proxyOrigin = '';
  private readonly activeSockets = new Set<Duplex>();
  private closed = false;

  constructor(options: OpenScienceAuthProxyOptions) {
    this.upstreamHost = options.upstreamHost;
    this.upstreamPort = options.upstreamPort;
    this.upstreamAuthToken = options.upstreamAuthToken;
    this.proxyAuthToken = options.proxyAuthToken ?? randomBytes(32).toString('hex');
  }

  getInfo(): OpenScienceAuthProxyInfo | null {
    if (!this.server || !this.proxyPort || this.closed) {
      return null;
    }
    return {
      port: this.proxyPort,
      host: this.proxyHost,
      origin: this.proxyOrigin,
      proxyAuthToken: this.proxyAuthToken,
    };
  }

  async start(): Promise<OpenScienceAuthProxyInfo> {
    if (this.closed) {
      throw new Error('Cannot start a closed OpenScienceAuthProxy.');
    }
    const server = http.createServer((req, res) => {
      this.handleHttpRequest(req, res);
    });
    server.on('connection', (socket) => {
      this.trackSocket(socket);
    });
    server.on('upgrade', (req, socket, head) => {
      this.trackSocket(socket);
      this.handleUpgrade(req, socket, head);
    });

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen({ host: '127.0.0.1', port: 0, exclusive: true }, () => {
        server.off('error', reject);
        resolve();
      });
    });

    const addr = server.address();
    if (!addr || typeof addr === 'string' || !addr.port) {
      server.close();
      throw new Error('Failed to bind authenticated OpenScience loopback proxy.');
    }

    this.server = server;
    this.proxyPort = addr.port;
    this.proxyHost = `127.0.0.1:${addr.port}`;
    this.proxyOrigin = `http://${this.proxyHost}`;

    return {
      port: this.proxyPort,
      host: this.proxyHost,
      origin: this.proxyOrigin,
      proxyAuthToken: this.proxyAuthToken,
    };
  }

  private trackSocket(socket: Duplex): void {
    this.activeSockets.add(socket);
    socket.once('close', () => {
      this.activeSockets.delete(socket);
    });
  }

  private validateProxyToken(req: IncomingMessage): boolean {
    const provided = getSingleHeader(req.headers, OPENSCIENCE_PROXY_AUTH_HEADER);
    if (typeof provided !== 'string' || !provided) {
      return false;
    }
    return timingSafeTokenEqual(provided, this.proxyAuthToken);
  }

  private buildUpstreamHeaders(req: IncomingMessage, isUpgrade: boolean): http.OutgoingHttpHeaders {
    const upstreamHostHeader = `${this.upstreamHost}:${this.upstreamPort}`;
    const upstreamOrigin = `http://${upstreamHostHeader}`;
    const headers: http.OutgoingHttpHeaders = {};

    for (const [rawKey, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      const key = rawKey.toLowerCase();
      if (
        key === OPENSCIENCE_PROXY_AUTH_HEADER
        || key === 'authorization'
        || key === 'host'
        || key === 'origin'
        || key === 'referer'
        || (!isUpgrade && (key === 'connection' || key === 'keep-alive' || key === 'upgrade' || key === 'proxy-connection'))
      ) {
        continue;
      }
      headers[key] = value;
    }

    headers.host = upstreamHostHeader;
    headers.authorization = `Bearer ${this.upstreamAuthToken}`;

    if (isUpgrade || req.headers.origin !== undefined) {
      headers.origin = upstreamOrigin;
    }

    const referer = getSingleHeader(req.headers, 'referer');
    if (typeof referer === 'string') {
      headers.referer = rewriteOriginPrefix(referer, this.proxyOrigin, upstreamOrigin);
    }

    return headers;
  }

  private handleHttpRequest(req: IncomingMessage, res: ServerResponse): void {
    const rawUrl = req.url || '/';

    if (!validateProxyHostHeader(req.headers.host, this.proxyHost)) {
      sendJsonError(res, 403, 'Forbidden host header.');
      return;
    }

    if (!this.validateProxyToken(req)) {
      sendJsonError(res, 401, 'Authentication required.');
      return;
    }

    if (!validateProxyOriginAndFetchMetadata(req, this.proxyOrigin, false)) {
      sendJsonError(res, 403, 'Forbidden cross-origin request.');
      return;
    }

    const upstreamOrigin = `http://${this.upstreamHost}:${this.upstreamPort}`;
    const upstreamReq = http.request(
      {
        hostname: this.upstreamHost,
        port: this.upstreamPort,
        method: req.method || 'GET',
        path: rawUrl,
        headers: this.buildUpstreamHeaders(req, false),
      },
      (upstreamRes) => {
        const outHeaders: http.OutgoingHttpHeaders = {};
        for (const [rawKey, value] of Object.entries(upstreamRes.headers)) {
          if (value === undefined) continue;
          const key = rawKey.toLowerCase();
          if (key === 'location' && typeof value === 'string') {
            outHeaders.location = rewriteOriginPrefix(value, upstreamOrigin, this.proxyOrigin);
            continue;
          }
          // Strip frame-blocking headers only for our controlled same-app BrowserWindow iframe.
          if (key === 'x-frame-options') {
            continue;
          }
          outHeaders[key] = value;
        }
        if (!outHeaders['x-content-type-options']) {
          outHeaders['x-content-type-options'] = 'nosniff';
        }
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.statusMessage, outHeaders);
        upstreamRes.pipe(res);
      },
    );

    upstreamReq.on('error', () => {
      sendJsonError(res, 502, 'Embedded OpenScience server unavailable.');
    });

    res.on('close', () => {
      if (!upstreamReq.destroyed) {
        upstreamReq.destroy();
      }
    });

    req.pipe(upstreamReq);
  }

  private handleUpgrade(req: IncomingMessage, clientSocket: Duplex, head: Buffer): void {
    const rawUrl = req.url || '/';

    if (!validateProxyHostHeader(req.headers.host, this.proxyHost)) {
      rejectUpgradeSocket(clientSocket, 403, 'Forbidden');
      return;
    }

    if (!this.validateProxyToken(req)) {
      rejectUpgradeSocket(clientSocket, 401, 'Unauthorized');
      return;
    }

    if (!validateProxyOriginAndFetchMetadata(req, this.proxyOrigin, true)) {
      rejectUpgradeSocket(clientSocket, 403, 'Forbidden');
      return;
    }

    const upstreamReq = http.request({
      hostname: this.upstreamHost,
      port: this.upstreamPort,
      method: req.method || 'GET',
      path: rawUrl,
      headers: this.buildUpstreamHeaders(req, true),
    });

    upstreamReq.on('upgrade', (upstreamRes, upstreamSocket, upstreamHead) => {
      this.trackSocket(upstreamSocket);

      const headerLines = [`HTTP/1.1 ${upstreamRes.statusCode ?? 101} ${upstreamRes.statusMessage || 'Switching Protocols'}`];
      const rawHeaders = upstreamRes.rawHeaders;
      for (let i = 0; i < rawHeaders.length; i += 2) {
        const name = rawHeaders[i];
        const value = rawHeaders[i + 1] ?? '';
        if (!name) continue;
        headerLines.push(`${name}: ${value}`);
      }
      headerLines.push('', '');

      try {
        clientSocket.write(headerLines.join('\r\n'));
        if (upstreamHead.length > 0) {
          clientSocket.write(upstreamHead);
        }
        if (head.length > 0) {
          upstreamSocket.write(head);
        }
      } catch {
        clientSocket.destroy();
        upstreamSocket.destroy();
        return;
      }

      const teardown = () => {
        if (!clientSocket.destroyed) clientSocket.destroy();
        if (!upstreamSocket.destroyed) upstreamSocket.destroy();
      };
      clientSocket.on('error', teardown);
      upstreamSocket.on('error', teardown);
      clientSocket.once('close', () => {
        if (!upstreamSocket.destroyed) upstreamSocket.destroy();
      });
      upstreamSocket.once('close', () => {
        if (!clientSocket.destroyed) clientSocket.destroy();
      });

      upstreamSocket.pipe(clientSocket);
      clientSocket.pipe(upstreamSocket);
    });

    upstreamReq.on('response', (upstreamRes) => {
      const statusCode = upstreamRes.statusCode ?? 502;
      const statusMessage = upstreamRes.statusMessage || 'Upgrade Rejected';
      const chunks: Buffer[] = [];
      upstreamRes.on('data', (chunk: Buffer) => chunks.push(chunk));
      upstreamRes.on('end', () => {
        const body = Buffer.concat(chunks);
        try {
          if (!clientSocket.destroyed) {
            clientSocket.write(
              `HTTP/1.1 ${statusCode} ${statusMessage}\r\n`
              + `Content-Length: ${body.length}\r\n`
              + 'Connection: close\r\n'
              + '\r\n',
            );
            if (body.length > 0) {
              clientSocket.write(body);
            }
            clientSocket.end();
          }
        } catch {
          clientSocket.destroy();
        }
      });
      upstreamRes.on('error', () => {
        rejectUpgradeSocket(clientSocket, 502, 'Bad Gateway');
      });
    });

    upstreamReq.on('error', () => {
      rejectUpgradeSocket(clientSocket, 502, 'Bad Gateway');
    });

    clientSocket.once('error', () => {
      if (!upstreamReq.destroyed) {
        upstreamReq.destroy();
      }
    });

    upstreamReq.end();
  }

  async close(): Promise<void> {
    this.closed = true;
    const activeServer = this.server;
    this.server = undefined;
    for (const socket of this.activeSockets) {
      try {
        socket.destroy();
      } catch {
        // Ignore already-closed sockets.
      }
    }
    this.activeSockets.clear();
    if (!activeServer) {
      return;
    }
    await new Promise<void>((resolve) => {
      activeServer.close(() => resolve());
    });
  }
}
