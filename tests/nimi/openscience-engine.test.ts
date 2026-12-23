import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OpenScienceBackend } from '../../src-electron/backend.js';
import { OpenScienceResearchCompanion } from '../../src-electron/research-companion.js';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('OpenScience real upstream engine E2E', () => {
  let userDataDir: string;
  let backend: OpenScienceBackend;

  beforeAll(async () => {
    userDataDir = mkdtempSync(path.join(os.tmpdir(), 'nimi-openscience-e2e-'));
    backend = new OpenScienceBackend({
      appRoot,
      userDataDir,
      packaged: false,
    });
    await backend.waitForReady();
  });

  afterAll(async () => {
    await backend?.stop().catch(() => undefined);
    if (userDataDir) {
      rmSync(userDataDir, { recursive: true, force: true });
    }
  });

  it('starts real upstream openscience server behind authenticated loopback proxy', async () => {
    const info = await backend.waitForReady();
    expect(info.version).toBe('2.0.156');
    expect(info.origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/u);

    const proxyAuth = backend.getProxyAuthConfig();
    expect(proxyAuth).not.toBeNull();

    // Unauthenticated proxy request must fail closed with 401.
    const unauth = await fetch(`${info.origin}/`);
    expect(unauth.status).toBe(401);

    // Cross-origin request with valid token must fail closed with 403.
    const crossOrigin = await fetch(`${info.origin}/`, {
      headers: {
        [proxyAuth!.headerName]: proxyAuth!.token,
        origin: 'https://evil.example',
      },
    });
    expect(crossOrigin.status).toBe(403);

    // Authorized proxy request serves the real embedded upstream SolidJS workbench HTML.
    const authorized = await fetch(`${info.origin}/`, {
      headers: {
        [proxyAuth!.headerName]: proxyAuth!.token,
      },
    });
    expect(authorized.status).toBe(200);
    const html = await authorized.text();
    expect(html).toContain('OpenScience');
    expect(html.length).toBeGreaterThan(500);
  });

  it('persists real SQLite experiments, metric points, and sessions across full server restart', async () => {
    const stubIntegration = {
      registerProvider: async () => ({
        targetRef: 'local-test',
        integrationId: 'io.github.nimiplatform.openscience.research.v1',
        displayName: 'OpenScience',
        accountLabel: 'local',
        kind: 1,
        available: true,
        operations: [],
        permittedOperations: [],
      }),
      pollProvider: async () => ({ calls: [], canceledCallIds: [] }),
      completeProvider: async () => undefined,
      unregisterProvider: async () => undefined,
    } as unknown as ConstructorParameters<typeof OpenScienceResearchCompanion>[0];
    const companion = new OpenScienceResearchCompanion(stubIntegration, backend);

    const session = await backend.createSession('CRISPR Off-Target Kinetics Study');
    expect(session.id).toMatch(/^ses_/u);

    const created = await companion.executeOperation(
      'experiments.createRun',
      JSON.stringify({
        name: 'crispr-kinetics-run-01',
        config: { temperature_c: 37, replicates: 4, guide: 'sgRNA-7' },
      }),
      new AbortController().signal,
    );
    const runId = String(created.id);
    expect(runId).toMatch(/^exp_/u);

    const logged = await companion.executeOperation(
      'experiments.logPoints',
      JSON.stringify({
        runId,
        points: [
          { step: 1, key: 'cleavage_pct', value: 64.5 },
          { step: 2, key: 'cleavage_pct', value: 89.2 },
        ],
      }),
      new AbortController().signal,
    );
    expect(logged).toEqual({ accepted: 2 });

    // Bind & revoke Nimi loopback AI provider dynamically through real PATCH /config.
    await backend.bindNimiLocalAiBridge({
      NIMI_AI_BASE_URL: 'http://127.0.0.1:49991/v1',
      NIMI_AI_API_KEY: 'session-nonce-test',
    });
    const statusBound = await companion.executeOperation('research.status', '{}', new AbortController().signal);
    expect(statusBound.nimi_bridge_bound).toBe(true);
    expect(Number(statusBound.run_count)).toBeGreaterThanOrEqual(1);

    await backend.bindNimiLocalAiBridge(null);
    const statusRevoked = await companion.executeOperation('research.status', '{}', new AbortController().signal);
    expect(statusRevoked.nimi_bridge_bound).toBe(false);

    // Fully stop and restart OpenScience on the same userDataDir to verify real SQLite durability.
    await backend.stop();
    backend = new OpenScienceBackend({
      appRoot,
      userDataDir,
      packaged: false,
    });
    await backend.waitForReady();

    const runsAfterRestart = await backend.listExperimentRuns(20);
    const persistedRun = runsAfterRestart.find((run) => run.id === runId);
    expect(persistedRun).toBeDefined();
    expect(persistedRun?.name).toBe('crispr-kinetics-run-01');
    expect(persistedRun?.points).toBe(2);
    expect(persistedRun?.lastStep).toBe(2);

    const sessionsAfterRestart = await backend.listSessions();
    expect(sessionsAfterRestart.some((s) => s.id === session.id)).toBe(true);
  });
});
