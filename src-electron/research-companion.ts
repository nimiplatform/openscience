import type { NimiElectronAppBusinessServices } from '@nimiplatform/kit/shell/electron/main';
import type { NimiIntegrationProviderCall } from '@nimiplatform/sdk/app';
import type {
  OpenScienceExperimentRun,
  OpenScienceReadyInfo,
  OpenScienceSessionSummary,
  OpenScienceWorkspaceSnapshot,
} from './backend.js';

export type OpenScienceIntegrationClient = Pick<
  NimiElectronAppBusinessServices['integration'],
  'registerProvider' | 'pollProvider' | 'completeProvider' | 'unregisterProvider'
>;

export interface OpenScienceCompanionBackend {
  waitForReady(): Promise<OpenScienceReadyInfo>;
  getWorkspaceSnapshot(signal?: AbortSignal): Promise<OpenScienceWorkspaceSnapshot>;
  listExperimentRuns(limit?: number, signal?: AbortSignal): Promise<OpenScienceExperimentRun[]>;
  listSessions(signal?: AbortSignal): Promise<OpenScienceSessionSummary[]>;
  createExperimentRun(
    input: { readonly name: string; readonly config?: Record<string, unknown> },
    signal?: AbortSignal,
  ): Promise<{ readonly id: string; readonly name: string }>;
  logExperimentPoints(
    runId: string,
    points: readonly { readonly step: number; readonly key: string; readonly value: number }[],
    signal?: AbortSignal,
  ): Promise<{ readonly accepted: number }>;
}

export const OPENSCIENCE_RESEARCH_INTEGRATION_ID = 'io.github.nimiplatform.openscience.research.v1';

export const OPENSCIENCE_RESEARCH_OPERATIONS = [
  {
    name: 'research.status',
    description: 'Inspect the local OpenScience research workspace, active project, sessions, and tracked experiment run summary',
    effect: 'read' as const,
    supportsCancel: false,
    retryPolicy: 'none' as const,
    inputSchemaJson: JSON.stringify({
      type: 'object',
      properties: {},
      required: [],
      additionalProperties: false,
    }),
    outputSchemaJson: JSON.stringify({ type: 'object' }),
  },
  {
    name: 'experiments.list',
    description: 'List tracked experiment runs stored in the local OpenScience SQLite ledger',
    effect: 'read' as const,
    supportsCancel: false,
    retryPolicy: 'none' as const,
    inputSchemaJson: JSON.stringify({
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 200 },
      },
      required: [],
      additionalProperties: false,
    }),
    outputSchemaJson: JSON.stringify({ type: 'object' }),
  },
  {
    name: 'experiments.createRun',
    description: 'Create a tracked experiment run in the local OpenScience SQLite ledger',
    effect: 'write' as const,
    supportsCancel: false,
    retryPolicy: 'none' as const,
    inputSchemaJson: JSON.stringify({
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 200 },
        config: { type: 'object' },
      },
      required: ['name'],
      additionalProperties: false,
    }),
    outputSchemaJson: JSON.stringify({ type: 'object' }),
  },
  {
    name: 'experiments.logPoints',
    description: 'Append numeric metric points to an existing tracked OpenScience experiment run',
    effect: 'write' as const,
    supportsCancel: false,
    retryPolicy: 'none' as const,
    inputSchemaJson: JSON.stringify({
      type: 'object',
      properties: {
        runId: { type: 'string', minLength: 1, maxLength: 128 },
        points: {
          type: 'array',
          minItems: 1,
          maxItems: 500,
          items: {
            type: 'object',
            properties: {
              step: { type: 'number' },
              key: { type: 'string', minLength: 1, maxLength: 120 },
              value: { type: 'number' },
            },
            required: ['step', 'key', 'value'],
            additionalProperties: false,
          },
        },
      },
      required: ['runId', 'points'],
      additionalProperties: false,
    }),
    outputSchemaJson: JSON.stringify({ type: 'object' }),
  },
] as const;

type ResearchOperationName = (typeof OPENSCIENCE_RESEARCH_OPERATIONS)[number]['name'];
const OPERATION_NAMES = new Set<string>(OPENSCIENCE_RESEARCH_OPERATIONS.map((op) => op.name));

function parseJsonObjectInput(rawInputJson: string): Record<string, unknown> {
  const trimmed = rawInputJson.trim();
  if (!trimmed) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('OPENSCIENCE_INVALID_INPUT');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('OPENSCIENCE_INVALID_INPUT');
  }
  return parsed as Record<string, unknown>;
}

function assertOnlyAllowedKeys(input: Record<string, unknown>, allowed: readonly string[]): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(input)) {
    if (!allowedSet.has(key)) {
      throw new Error('OPENSCIENCE_INVALID_INPUT');
    }
  }
}

function extractErrorCode(error: unknown): string {
  if (error instanceof Error) {
    const match = error.message.match(/^(OPENSCIENCE_[A-Z0-9_]+)/u);
    if (match?.[1]) return match[1];
  }
  return 'OPENSCIENCE_REQUEST_FAILED';
}

export class OpenScienceResearchCompanion {
  private readonly lifetime = new AbortController();
  private target?: string;
  private readonly active = new Map<string, AbortController>();

  constructor(
    private readonly integration: OpenScienceIntegrationClient,
    private readonly backend: OpenScienceCompanionBackend,
  ) {}

  getTargetRef(): string | undefined {
    return this.target;
  }

  async serve(): Promise<void> {
    const registration = await this.integration.registerProvider({
      integrationId: OPENSCIENCE_RESEARCH_INTEGRATION_ID,
      displayName: 'OpenScience research workbench on this PC',
      operations: [...OPENSCIENCE_RESEARCH_OPERATIONS],
      skill: 'Inspect local OpenScience projects, research sessions, and SQLite experiment runs, or record new experiment runs and metric points. Home authorizes read and write operations individually.',
    });
    this.target = registration.targetRef;

    try {
      while (!this.lifetime.signal.aborted) {
        const batch = await this.integration.pollProvider({ waitMs: 25_000 });
        if (this.lifetime.signal.aborted) break;
        for (const canceledCallId of batch.canceledCallIds) {
          this.active.get(canceledCallId)?.abort();
        }
        for (const call of batch.calls) {
          void this.handleCall(call).catch(() => {
            // Invalidated sessions cannot deliver completions.
          });
        }
      }
    } finally {
      this.stop();
      if (this.target) {
        try {
          await this.integration.unregisterProvider({ targetRef: this.target });
        } catch {
          // Ignore unregister failure after session invalidation.
        }
      }
    }
  }

  stop(): void {
    this.lifetime.abort();
    for (const controller of this.active.values()) {
      controller.abort();
    }
  }

  async executeOperation(
    operation: ResearchOperationName,
    rawInputJson: string,
    signal: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const input = parseJsonObjectInput(rawInputJson);
    signal.throwIfAborted();

    switch (operation) {
      case 'research.status': {
        assertOnlyAllowedKeys(input, []);
        const snapshot = await this.backend.getWorkspaceSnapshot(signal);
        return {
          openscience_version: snapshot.version,
          workspace_dir: snapshot.workspaceDir,
          project_id: snapshot.project?.id ?? null,
          session_count: snapshot.sessions.length,
          run_count: snapshot.runs.length,
          nimi_bridge_bound: snapshot.nimiBridgeBound,
        };
      }

      case 'experiments.list': {
        assertOnlyAllowedKeys(input, ['limit']);
        const limit = typeof input.limit === 'number' && Number.isInteger(input.limit) ? input.limit : 50;
        const runs = await this.backend.listExperimentRuns(limit, signal);
        return { count: runs.length, runs };
      }

      case 'experiments.createRun': {
        assertOnlyAllowedKeys(input, ['name', 'config']);
        if (typeof input.name !== 'string' || !input.name.trim() || input.name.length > 200) {
          throw new Error('OPENSCIENCE_INVALID_INPUT');
        }
        let config: Record<string, unknown> | undefined;
        if (input.config !== undefined) {
          if (!input.config || typeof input.config !== 'object' || Array.isArray(input.config)) {
            throw new Error('OPENSCIENCE_INVALID_INPUT');
          }
          config = input.config as Record<string, unknown>;
        }
        const created = await this.backend.createExperimentRun({ name: input.name, config }, signal);
        return { id: created.id, name: created.name };
      }

      case 'experiments.logPoints': {
        assertOnlyAllowedKeys(input, ['runId', 'points']);
        if (typeof input.runId !== 'string' || !input.runId.trim()) {
          throw new Error('OPENSCIENCE_INVALID_INPUT');
        }
        if (!Array.isArray(input.points) || input.points.length === 0 || input.points.length > 500) {
          throw new Error('OPENSCIENCE_INVALID_INPUT');
        }
        const validated: { step: number; key: string; value: number }[] = [];
        for (const item of input.points) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            throw new Error('OPENSCIENCE_INVALID_INPUT');
          }
          const rec = item as Record<string, unknown>;
          if (
            typeof rec.step !== 'number' || !Number.isFinite(rec.step)
            || typeof rec.key !== 'string' || !rec.key.trim()
            || typeof rec.value !== 'number' || !Number.isFinite(rec.value)
          ) {
            throw new Error('OPENSCIENCE_INVALID_INPUT');
          }
          validated.push({ step: rec.step, key: rec.key.trim(), value: rec.value });
        }
        return this.backend.logExperimentPoints(input.runId, validated, signal);
      }
    }
  }

  private async dispatch(call: NimiIntegrationProviderCall, signal: AbortSignal): Promise<Record<string, unknown>> {
    if (call.targetRef !== this.target || !call.consumerRef || !OPERATION_NAMES.has(call.operation)) {
      throw new Error('OPENSCIENCE_OPERATION_UNAVAILABLE');
    }
    return this.executeOperation(call.operation as ResearchOperationName, call.inputJson, signal);
  }

  private async handleCall(call: NimiIntegrationProviderCall): Promise<void> {
    const controller = new AbortController();
    this.active.set(call.callId, controller);
    try {
      let resultJson = '';
      let errorCode = '';
      try {
        resultJson = JSON.stringify(await this.dispatch(call, controller.signal));
      } catch (error) {
        errorCode = extractErrorCode(error);
      }
      if (controller.signal.aborted || this.lifetime.signal.aborted) {
        return;
      }
      await this.integration.completeProvider({
        callId: call.callId,
        resultJson,
        errorCode,
      });
    } finally {
      this.active.delete(call.callId);
    }
  }
}
