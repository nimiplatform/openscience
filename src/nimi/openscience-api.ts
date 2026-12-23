export interface OpenScienceRuntimeInfo {
  readonly appUrl: string;
  readonly origin: string;
  readonly port: number;
  readonly version: string;
  readonly workspaceDir: string;
  readonly dataDir: string;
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

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const payload = (await response.json()) as { ok?: boolean; error?: string } & T;
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }
  return payload;
}

export function fetchRuntimeInfo(signal?: AbortSignal): Promise<OpenScienceRuntimeInfo> {
  return fetchJson<OpenScienceRuntimeInfo>('/api/nimi-openscience/runtime-info', { signal });
}

export function fetchWorkspaceSnapshot(signal?: AbortSignal): Promise<OpenScienceWorkspaceSnapshot> {
  return fetchJson<OpenScienceWorkspaceSnapshot>('/api/nimi-openscience/workspace-snapshot', { signal });
}

export async function createExperimentRun(
  name: string,
  config?: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ readonly id: string; readonly name: string }> {
  const result = await fetchJson<{ created: { id: string; name: string } }>(
    '/api/nimi-openscience/experiments/create',
    {
      method: 'POST',
      body: JSON.stringify({ name, ...(config ? { config } : {}) }),
      signal,
    },
  );
  return result.created;
}

export async function openWorkspaceFolder(): Promise<void> {
  await fetchJson('/api/nimi-openscience/open-workspace-dir', { method: 'POST' });
}
