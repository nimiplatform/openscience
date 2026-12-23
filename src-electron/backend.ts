import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { NimiElectronLocalAiBridgeEnv } from '@nimiplatform/kit/shell/electron/main';
import {
  OPENSCIENCE_PROXY_AUTH_HEADER,
  OpenScienceAuthProxy,
} from './openscience-proxy.js';

export const NIMI_OPENSCIENCE_API_PREFIX = '/api/nimi-openscience/';

export function isNimiOpenScienceApiPath(pathname: string): boolean {
  return pathname.startsWith(NIMI_OPENSCIENCE_API_PREFIX);
}

export interface OpenScienceBackendOptions {
  readonly appRoot: string;
  readonly userDataDir: string;
  readonly packaged: boolean;
  readonly resourcesPath?: string;
}

export interface OpenScienceReadyInfo {
  readonly appUrl: string;
  readonly origin: string;
  readonly host: string;
  readonly port: number;
  readonly upstreamOrigin: string;
  readonly pid: number;
  readonly version: string;
  readonly workspaceDir: string;
  readonly dataDir: string;
}

export interface OpenScienceProxyAuthConfig {
  readonly host: string;
  readonly origin: string;
  readonly headerName: string;
  readonly token: string;
}

export interface OpenScienceProjectSummary {
  readonly id: string;
  readonly worktree: string;
}

export interface OpenScienceSessionSummary {
  readonly id: string;
  readonly title: string;
  readonly slug?: string;
  readonly directory?: string;
  readonly updatedAt?: number;
}

export interface OpenScienceExperimentRun {
  readonly id: string;
  readonly projectID: string;
  readonly name: string;
  readonly status: string;
  readonly source: string;
  readonly config?: Record<string, unknown>;
  readonly points?: number;
  readonly lastStep?: number | null;
  readonly createdAt?: number;
}

export interface OpenScienceWorkspaceSnapshot {
  readonly version: string;
  readonly workspaceDir: string;
  readonly project: OpenScienceProjectSummary | null;
  readonly sessions: readonly OpenScienceSessionSummary[];
  readonly runs: readonly OpenScienceExperimentRun[];
  readonly nimiBridgeBound: boolean;
}

async function allocateFreeLoopbackPort(): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.once('error', reject);
    server.listen({ host: '127.0.0.1', port: 0, exclusive: true }, () => {
      const address = server.address();
      if (!address || typeof address === 'string' || !address.port) {
        server.close(() => reject(new Error('Failed to allocate loopback port for OpenScience.')));
        return;
      }
      const { port } = address;
      server.close((closeErr) => {
        if (closeErr) reject(closeErr);
        else resolve(port);
      });
    });
  });
}

function resolveOpenScienceBinary(options: OpenScienceBackendOptions): string {
  const binaryName = process.platform === 'win32' ? 'openscience.exe' : 'openscience';
  const candidates: string[] = [];
  if (options.packaged) {
    const resRoot = options.resourcesPath ?? (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    if (resRoot) {
      candidates.push(path.join(resRoot, 'openscience-runtime', 'bin', binaryName));
    }
  }
  candidates.push(path.join(options.appRoot, '.nimi', 'local', 'openscience-runtime', 'bin', binaryName));

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `Unable to locate embedded OpenScience binary. Checked: ${candidates.join(', ')}. Run pnpm run build:openscience-runtime.`,
  );
}

function seedStarterWorkspace(workspaceDir: string): void {
  mkdirSync(workspaceDir, { recursive: true });
  const readmePath = path.join(workspaceDir, 'README.md');
  if (!existsSync(readmePath)) {
    writeFileSync(
      readmePath,
      [
        '# OpenScience Local Research Workspace',
        '',
        'This directory is managed locally inside your Nimi host profile.',
        'Experiments, tracked metric runs, sessions, and provenance artifacts are stored locally in SQLite.',
        '',
      ].join('\n'),
      'utf8',
    );
  }
}

export class OpenScienceBackend {
  private readonly options: OpenScienceBackendOptions;
  private readonly workspaceDir: string;
  private readonly dataDir: string;
  private readonly configDir: string;
  private readonly xdgRoot: string;
  private readonly upstreamAuthToken = randomBytes(32).toString('hex');
  private child?: ChildProcess;
  private proxy?: OpenScienceAuthProxy;
  private readyInfo?: OpenScienceReadyInfo;
  private startPromise?: Promise<OpenScienceReadyInfo>;
  private stopping = false;
  private nimiBridgeBound = false;

  constructor(options: OpenScienceBackendOptions) {
    this.options = options;
    this.workspaceDir = path.join(options.userDataDir, 'openscience-workspace');
    this.dataDir = path.join(options.userDataDir, 'openscience-data');
    this.configDir = path.join(options.userDataDir, 'openscience-config');
    this.xdgRoot = path.join(options.userDataDir, 'openscience-xdg');
  }

  getWorkspaceDir(): string {
    return this.workspaceDir;
  }

  getDataDir(): string {
    return this.dataDir;
  }

  getHost(): string | undefined {
    return this.readyInfo?.host;
  }

  getOrigin(): string | undefined {
    return this.readyInfo?.origin;
  }

  getProxyAuthConfig(): OpenScienceProxyAuthConfig | null {
    const info = this.proxy?.getInfo();
    if (!info) {
      return null;
    }
    return {
      host: info.host,
      origin: info.origin,
      headerName: OPENSCIENCE_PROXY_AUTH_HEADER,
      token: info.proxyAuthToken,
    };
  }

  waitForReady(): Promise<OpenScienceReadyInfo> {
    if (this.readyInfo) {
      return Promise.resolve(this.readyInfo);
    }
    if (!this.startPromise) {
      this.startPromise = this.startInternal().catch((error: unknown) => {
        this.startPromise = undefined;
        throw error;
      });
    }
    return this.startPromise;
  }

  private async startInternal(): Promise<OpenScienceReadyInfo> {
    if (this.stopping) {
      throw new Error('OpenScience backend is stopping.');
    }

    seedStarterWorkspace(this.workspaceDir);
    mkdirSync(this.dataDir, { recursive: true });
    mkdirSync(this.configDir, { recursive: true });
    mkdirSync(path.join(this.xdgRoot, 'data'), { recursive: true });
    mkdirSync(path.join(this.xdgRoot, 'config'), { recursive: true });
    mkdirSync(path.join(this.xdgRoot, 'cache'), { recursive: true });
    mkdirSync(path.join(this.xdgRoot, 'state'), { recursive: true });

    const binaryPath = resolveOpenScienceBinary(this.options);
    const upstreamPort = await allocateFreeLoopbackPort();

    const child = spawn(binaryPath, ['serve', '--port', String(upstreamPort), '--format', 'json'], {
      cwd: this.workspaceDir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        OPENSCIENCE_AUTH_TOKEN: this.upstreamAuthToken,
        OPENSCIENCE_DATA_DIR: this.dataDir,
        OPENSCIENCE_CONFIG_DIR: this.configDir,
        XDG_DATA_HOME: path.join(this.xdgRoot, 'data'),
        XDG_CONFIG_HOME: path.join(this.xdgRoot, 'config'),
        XDG_CACHE_HOME: path.join(this.xdgRoot, 'cache'),
        XDG_STATE_HOME: path.join(this.xdgRoot, 'state'),
        OPENSCIENCE_DISABLE_AUTOUPDATE: '1',
        OPENSCIENCE_DISABLE_MODELS_FETCH: '1',
        OPENSCIENCE_DISABLE_LSP_DOWNLOAD: '1',
      },
    });
    this.child = child;

    const readyPayload = await new Promise<{ url: string; pid: number; version: string }>((resolve, reject) => {
      const stderrChunks: string[] = [];
      let stdoutBuffer = '';
      let settled = false;

      const finish = (err: Error | null, payload?: { url: string; pid: number; version: string }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err || !payload) {
          reject(err ?? new Error('OpenScience server failed to report readiness.'));
        } else {
          resolve(payload);
        }
      };

      const timer = setTimeout(() => {
        finish(new Error(`Timed out waiting for OpenScience server startup. ${stderrChunks.join('').trim()}`));
      }, 30_000);

      child.stdout?.on('data', (chunk: Buffer) => {
        stdoutBuffer += chunk.toString('utf8');
        const lines = stdoutBuffer.split(/\r?\n/u);
        stdoutBuffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          const trimmed = rawLine.trim();
          if (!trimmed.startsWith('{')) continue;
          try {
            const parsed = JSON.parse(trimmed) as {
              type?: string;
              url?: string;
              pid?: number;
              version?: string;
            };
            if (parsed.type === 'server.ready' && typeof parsed.url === 'string') {
              finish(null, {
                url: parsed.url,
                pid: typeof parsed.pid === 'number' ? parsed.pid : (child.pid ?? 0),
                version: typeof parsed.version === 'string' ? parsed.version : '2.0.156',
              });
              return;
            }
          } catch {
            // Ignore non-JSON stdout lines.
          }
        }
      });

      child.stderr?.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        stderrChunks.push(text);
        if (stderrChunks.length > 40) stderrChunks.shift();
      });

      child.once('error', (error) => {
        finish(new Error(`Failed to spawn OpenScience server: ${error.message}`));
      });

      child.once('exit', (code, signal) => {
        finish(
          new Error(
            `OpenScience server exited before ready (code=${String(code)}, signal=${String(signal)}). ${stderrChunks.join('').trim()}`,
          ),
        );
      });
    });

    const parsedUpstream = new URL(readyPayload.url);
    const resolvedUpstreamPort = parsedUpstream.port ? Number(parsedUpstream.port) : upstreamPort;
    const proxy = new OpenScienceAuthProxy({
      upstreamHost: '127.0.0.1',
      upstreamPort: resolvedUpstreamPort,
      upstreamAuthToken: this.upstreamAuthToken,
    });
    const proxyInfo = await proxy.start();
    this.proxy = proxy;

    const info: OpenScienceReadyInfo = {
      appUrl: `${proxyInfo.origin}/`,
      origin: proxyInfo.origin,
      host: proxyInfo.host,
      port: proxyInfo.port,
      upstreamOrigin: `http://127.0.0.1:${resolvedUpstreamPort}`,
      pid: readyPayload.pid,
      version: readyPayload.version,
      workspaceDir: this.workspaceDir,
      dataDir: this.dataDir,
    };
    this.readyInfo = info;
    return info;
  }

  private async fetchUpstreamJson<T>(
    apiPath: string,
    init?: {
      readonly method?: string;
      readonly body?: unknown;
      readonly signal?: AbortSignal;
      readonly includeDirectory?: boolean;
    },
  ): Promise<T> {
    const info = await this.waitForReady();
    const url = new URL(apiPath, info.upstreamOrigin);
    if (init?.includeDirectory !== false && !url.searchParams.has('directory')) {
      url.searchParams.set('directory', info.workspaceDir);
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.upstreamAuthToken}`,
      Accept: 'application/json',
    };
    let serializedBody: string | undefined;
    if (init?.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      serializedBody = JSON.stringify(init.body);
    }
    const response = await fetch(url.toString(), {
      method: init?.method ?? 'GET',
      headers,
      body: serializedBody,
      signal: init?.signal,
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).trim();
      throw new Error(`OpenScience API ${init?.method ?? 'GET'} ${apiPath} failed (${response.status}): ${detail}`);
    }
    return (await response.json()) as T;
  }

  async bindNimiLocalAiBridge(env: NimiElectronLocalAiBridgeEnv | null, signal?: AbortSignal): Promise<void> {
    if (!env) {
      this.nimiBridgeBound = false;
      if (!this.readyInfo) return;
      try {
        await this.fetchUpstreamJson('/config', {
          method: 'PATCH',
          signal,
          body: {
            provider: {
              nimi: {
                name: 'Nimi AI Runtime (Disconnected)',
                npm: '@ai-sdk/openai-compatible',
                api: 'http://127.0.0.1:0/v1',
                options: {
                  baseURL: 'http://127.0.0.1:0/v1',
                  apiKey: 'revoked',
                  selfHosted: true,
                },
                models: {},
              },
            },
          },
        });
      } catch {
        // Ignore config teardown errors during shutdown or restart.
      }
      return;
    }

    await this.fetchUpstreamJson('/config', {
      method: 'PATCH',
      signal,
      body: {
        model: 'nimi/slot:lab_scientist',
        small_model: 'nimi/slot:lab_scientist',
        provider: {
          nimi: {
            name: 'Nimi AI Runtime',
            npm: '@ai-sdk/openai-compatible',
            api: env.NIMI_AI_BASE_URL,
            options: {
              baseURL: env.NIMI_AI_BASE_URL,
              apiKey: env.NIMI_AI_API_KEY,
              selfHosted: true,
            },
            models: {
              'slot:lab_scientist': {
                name: 'Nimi AI Research Assistant (lab_scientist)',
                tool_call: true,
                reasoning: false,
                temperature: true,
                cost: { input: 0, output: 0 },
                limit: { context: 32_768, output: 8_192 },
              },
            },
          },
        },
      },
    });
    this.nimiBridgeBound = true;
  }

  async getCurrentProject(signal?: AbortSignal): Promise<OpenScienceProjectSummary | null> {
    try {
      const project = await this.fetchUpstreamJson<{ id?: string; worktree?: string }>('/project/current', { signal });
      if (!project || typeof project.id !== 'string') return null;
      return {
        id: project.id,
        worktree: typeof project.worktree === 'string' ? project.worktree : this.workspaceDir,
      };
    } catch {
      return null;
    }
  }

  async listSessions(signal?: AbortSignal): Promise<OpenScienceSessionSummary[]> {
    const raw = await this.fetchUpstreamJson<Array<Record<string, unknown>>>('/session', { signal });
    if (!Array.isArray(raw)) return [];
    return raw.map((item) => {
      const time = item.time && typeof item.time === 'object' ? (item.time as Record<string, unknown>) : undefined;
      return {
        id: String(item.id ?? ''),
        title: String(item.title ?? 'Untitled session'),
        slug: typeof item.slug === 'string' ? item.slug : undefined,
        directory: typeof item.directory === 'string' ? item.directory : undefined,
        updatedAt: typeof time?.updated === 'number' ? time.updated : undefined,
      };
    });
  }

  async createSession(title: string, signal?: AbortSignal): Promise<OpenScienceSessionSummary> {
    const item = await this.fetchUpstreamJson<Record<string, unknown>>('/session', {
      method: 'POST',
      signal,
      body: { title: title.trim() || 'New Research Session' },
    });
    const time = item.time && typeof item.time === 'object' ? (item.time as Record<string, unknown>) : undefined;
    return {
      id: String(item.id ?? ''),
      title: String(item.title ?? title),
      slug: typeof item.slug === 'string' ? item.slug : undefined,
      directory: typeof item.directory === 'string' ? item.directory : undefined,
      updatedAt: typeof time?.updated === 'number' ? time.updated : undefined,
    };
  }

  async listExperimentRuns(limit = 50, signal?: AbortSignal): Promise<OpenScienceExperimentRun[]> {
    const clamped = Math.max(1, Math.min(200, Math.floor(limit)));
    const raw = await this.fetchUpstreamJson<Array<Record<string, unknown>>>(`/experiments/runs?limit=${clamped}`, {
      signal,
    });
    if (!Array.isArray(raw)) return [];
    return raw.map((run) => ({
      id: String(run.id ?? ''),
      projectID: String(run.projectID ?? ''),
      name: String(run.name ?? ''),
      status: String(run.status ?? 'unknown'),
      source: String(run.source ?? 'external'),
      config: run.config && typeof run.config === 'object' ? (run.config as Record<string, unknown>) : undefined,
      points: typeof run.points === 'number' ? run.points : undefined,
      lastStep: typeof run.lastStep === 'number' ? run.lastStep : null,
      createdAt: typeof run.createdAt === 'number' ? run.createdAt : undefined,
    }));
  }

  async createExperimentRun(
    input: { readonly name: string; readonly config?: Record<string, unknown> },
    signal?: AbortSignal,
  ): Promise<{ readonly id: string; readonly name: string }> {
    const cleanName = input.name.trim();
    if (!cleanName || cleanName.length > 200) {
      throw new Error('OPENSCIENCE_INVALID_INPUT: Experiment run name must be 1..200 characters.');
    }
    const created = await this.fetchUpstreamJson<{ id: string }>('/experiments/ingest/runs', {
      method: 'POST',
      signal,
      body: {
        name: cleanName,
        ...(input.config ? { config: input.config } : {}),
      },
    });
    return { id: created.id, name: cleanName };
  }

  async logExperimentPoints(
    runId: string,
    points: readonly { readonly step: number; readonly key: string; readonly value: number }[],
    signal?: AbortSignal,
  ): Promise<{ readonly accepted: number }> {
    const cleanId = runId.trim();
    if (!cleanId) {
      throw new Error('OPENSCIENCE_INVALID_INPUT: runId is required.');
    }
    return this.fetchUpstreamJson<{ accepted: number }>(
      `/experiments/ingest/runs/${encodeURIComponent(cleanId)}/points`,
      {
        method: 'POST',
        signal,
        body: { points },
      },
    );
  }

  async getWorkspaceSnapshot(signal?: AbortSignal): Promise<OpenScienceWorkspaceSnapshot> {
    const info = await this.waitForReady();
    const [project, sessions, runs] = await Promise.all([
      this.getCurrentProject(signal),
      this.listSessions(signal).catch(() => []),
      this.listExperimentRuns(50, signal).catch(() => []),
    ]);
    return {
      version: info.version,
      workspaceDir: info.workspaceDir,
      project,
      sessions,
      runs,
      nimiBridgeBound: this.nimiBridgeBound,
    };
  }

  async stop(): Promise<void> {
    this.stopping = true;
    const activeProxy = this.proxy;
    this.proxy = undefined;
    if (activeProxy) {
      await activeProxy.close().catch(() => undefined);
    }

    const activeChild = this.child;
    this.child = undefined;
    this.readyInfo = undefined;
    this.startPromise = undefined;
    this.nimiBridgeBound = false;

    if (!activeChild || activeChild.exitCode !== null) {
      return;
    }

    await new Promise<void>((resolve) => {
      const killTimer = setTimeout(() => {
        try {
          activeChild.kill('SIGKILL');
        } catch {
          // Ignore already-dead process.
        }
        resolve();
      }, 3_000);
      activeChild.once('exit', () => {
        clearTimeout(killTimer);
        resolve();
      });
      try {
        activeChild.kill('SIGTERM');
      } catch {
        clearTimeout(killTimer);
        resolve();
      }
    });
  }
}
