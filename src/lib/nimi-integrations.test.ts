import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { createDefaultWorkbenchState } from '@/science/seed';

const requireNimiRuntimeMock = vi.fn();

vi.mock('@nimiplatform/app-shell', () => ({
  getNimiShell: () => null,
  waitForNimiShell: () => Promise.reject(new Error('no shell')),
  requireNimiRuntime: (...args: unknown[]) => requireNimiRuntimeMock(...args),
}));

import {
  dispatchOpenScienceOperation,
  OPENSCIENCE_GET_SUMMARY_OP,
  OPENSCIENCE_INTEGRATION_ID,
  OPENSCIENCE_LIST_EXPERIMENTS_OP,
  OPENSCIENCE_OPERATIONS,
  requestIntegrationRuntimeScope,
  serveOpenScienceIntegrationScope,
} from './nimi-integrations';

describe('OpenScience Nimi cross-app integration provider', () => {
  const state = createDefaultWorkbenchState();
  const readState = () => state;

  it('declares read-only operations with retryPolicy none and supportsCancel false', () => {
    expect(OPENSCIENCE_OPERATIONS).toHaveLength(2);
    for (const op of OPENSCIENCE_OPERATIONS) {
      expect(op.effect).toBe('read');
      expect(op.retryPolicy).toBe('none');
      expect(op.supportsCancel).toBe(false);
      expect(() => JSON.parse(op.inputSchemaJson)).not.toThrow();
      expect(() => JSON.parse(op.outputSchemaJson)).not.toThrow();
    }
    expect(OPENSCIENCE_OPERATIONS.map((o) => o.name)).toEqual([
      OPENSCIENCE_LIST_EXPERIMENTS_OP,
      OPENSCIENCE_GET_SUMMARY_OP,
    ]);
  });

  it('dispatches experiments.list with status, domain, search, and limit filters', () => {
    const all = dispatchOpenScienceOperation(readState, OPENSCIENCE_LIST_EXPERIMENTS_OP, '{}') as {
      totalCount: number;
      returnedCount: number;
      experiments: { code: string; status: string; quickStats: { r: number | null } }[];
    };
    expect(all.totalCount).toBe(3);
    expect(all.returnedCount).toBe(3);
    expect(all.experiments[0].quickStats.r).not.toBeNull();

    const filtered = dispatchOpenScienceOperation(
      readState,
      OPENSCIENCE_LIST_EXPERIMENTS_OP,
      JSON.stringify({ status: 'Running', domain: 'Materials' }),
    ) as { totalCount: number; experiments: { code: string }[] };
    expect(filtered.totalCount).toBe(1);
    expect(filtered.experiments[0].code).toBe('EXP-002');
  });

  it('dispatches experiments.get_summary by code, experimentId, or active default', () => {
    const byCode = dispatchOpenScienceOperation(
      readState,
      OPENSCIENCE_GET_SUMMARY_OP,
      JSON.stringify({ code: 'EXP-002' }),
    ) as {
      code: string;
      yStats: { n: number };
      regression: { slope: number };
      welchTTest: { significant05: boolean };
    };
    expect(byCode.code).toBe('EXP-002');
    expect(byCode.yStats.n).toBe(12);
    expect(byCode.regression.slope).toBeLessThan(0);
    expect(byCode.welchTTest.significant05).toBe(true);

    const activeDefault = dispatchOpenScienceOperation(
      readState,
      OPENSCIENCE_GET_SUMMARY_OP,
      '{}',
    ) as { code: string };
    expect(activeDefault.code).toBe('EXP-001');
  });

  it('throws deterministic OPENSCIENCE_* errors on invalid JSON, unknown experiment, or unsupported op', () => {
    expect(() =>
      dispatchOpenScienceOperation(readState, OPENSCIENCE_LIST_EXPERIMENTS_OP, '{bad-json'),
    ).toThrow('OPENSCIENCE_INVALID_INPUT');

    expect(() =>
      dispatchOpenScienceOperation(
        readState,
        OPENSCIENCE_GET_SUMMARY_OP,
        JSON.stringify({ code: 'EXP-999' }),
      ),
    ).toThrow('OPENSCIENCE_EXPERIMENT_NOT_FOUND');

    expect(() =>
      dispatchOpenScienceOperation(readState, 'experiments.delete_all', '{}'),
    ).toThrow('OPENSCIENCE_UNSUPPORTED_OPERATION');
  });

  it('registers, polls, completes calls, unregisters cleanly, and omits action in integration scope helper', async () => {
    requireNimiRuntimeMock.mockResolvedValueOnce({ ok: false });
    await requestIntegrationRuntimeScope('OpenScience Integration');
    expect(requireNimiRuntimeMock).toHaveBeenCalledWith({
      feature: 'OpenScience Integration',
      silent: true,
    });
    expect(requireNimiRuntimeMock.mock.calls[0][0]).not.toHaveProperty('action');

    const controller = new AbortController();
    let pollCount = 0;

    const completeProvider = vi.fn(async () => {
      controller.abort();
      return { ok: true };
    });
    const unregisterProvider = vi.fn(async () => ({ ok: true }));
    const registerProvider = vi.fn(async () => ({
      targetRef: 'target-openscience-1',
    }));

    const mockProvider: NimiAppIntegrationProvider = {
      registerProvider,
      unregisterProvider,
      pollProvider: vi.fn(async () => {
        pollCount += 1;
        if (pollCount === 1) {
          return {
            calls: [
              {
                callId: 'call-sci-1',
                targetRef: 'target-openscience-1',
                operation: OPENSCIENCE_GET_SUMMARY_OP,
                inputJson: JSON.stringify({ code: 'EXP-003' }),
              },
            ],
          };
        }
        return { calls: [] };
      }),
      completeProvider,
    } as unknown as NimiAppIntegrationProvider;

    await serveOpenScienceIntegrationScope(mockProvider, readState, controller.signal);

    expect(registerProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        integrationId: OPENSCIENCE_INTEGRATION_ID,
      }),
    );
    expect(completeProvider).toHaveBeenCalledTimes(1);
    const completedArg = (
      completeProvider.mock.calls[0] as unknown as [
        { callId: string; resultJson: string; errorCode: string },
      ]
    )[0];
    expect(completedArg.callId).toBe('call-sci-1');
    expect(completedArg.errorCode).toBe('');
    const result = JSON.parse(completedArg.resultJson) as { code: string; status: string };
    expect(result.code).toBe('EXP-003');
    expect(result.status).toBe('Published');
    expect(unregisterProvider).toHaveBeenCalledWith({ targetRef: 'target-openscience-1' });
  });
});
