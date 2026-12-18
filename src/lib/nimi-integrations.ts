import {
  getNimiShell,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiAppScope,
  type NimiRequireRuntimeResult,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import { loadWorkbenchState } from '@/science/seed';
import { analyzeExperimentDataset } from '@/science/stats';
import type { Experiment, ExperimentStatus, WorkbenchState } from '@/science/types';

export const OPENSCIENCE_INTEGRATION_ID = 'io.github.nimiplatform.openscience.experiments.v1';
export const OPENSCIENCE_DISPLAY_NAME = 'OpenScience · Experiments & Statistics';
export const OPENSCIENCE_LIST_EXPERIMENTS_OP = 'experiments.list';
export const OPENSCIENCE_GET_SUMMARY_OP = 'experiments.get_summary';

export interface ExperimentsListInput {
  readonly status?: ExperimentStatus;
  readonly domain?: string;
  readonly search?: string;
  readonly limit?: number;
}

export interface ExperimentListItem {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly domain: string;
  readonly status: ExperimentStatus;
  readonly hypothesis: string;
  readonly independentVar: string;
  readonly dependentVar: string;
  readonly rowCount: number;
  readonly protocolCompleted: number;
  readonly protocolTotal: number;
  readonly updatedAt: string;
  readonly quickStats: {
    readonly n: number;
    readonly yMean: number | null;
    readonly ySd: number | null;
    readonly r: number | null;
    readonly rSquared: number | null;
    readonly welchPValue: number | null;
  };
}

export interface ExperimentsListOutput {
  readonly totalCount: number;
  readonly returnedCount: number;
  readonly activeExperimentId: string;
  readonly experiments: readonly ExperimentListItem[];
}

export interface ExperimentGetSummaryInput {
  readonly experimentId?: string;
  readonly code?: string;
}

export interface ExperimentGetSummaryOutput {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly domain: string;
  readonly status: ExperimentStatus;
  readonly hypothesis: string;
  readonly independentVar: string;
  readonly dependentVar: string;
  readonly controlCondition: string;
  readonly protocolCompleted: number;
  readonly protocolTotal: number;
  readonly observations: string;
  readonly findings: string;
  readonly citationCount: number;
  readonly rowCount: number;
  readonly xColumn: string;
  readonly yColumn: string;
  readonly groupColumn: string | null;
  readonly yStats: {
    readonly n: number;
    readonly mean: number;
    readonly median: number;
    readonly sd: number;
    readonly sem: number;
    readonly min: number;
    readonly max: number;
  } | null;
  readonly regression: {
    readonly n: number;
    readonly slope: number;
    readonly intercept: number;
    readonly r: number;
    readonly rSquared: number;
  } | null;
  readonly welchTTest: {
    readonly groupA: string;
    readonly groupB: string;
    readonly meanA: number;
    readonly meanB: number;
    readonly tStat: number;
    readonly df: number;
    readonly pValue: number;
    readonly significant05: boolean;
    readonly cohensD: number;
  } | null;
  readonly updatedAt: string;
}

const LIST_EXPERIMENTS_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    status: {
      type: 'string',
      enum: ['Planned', 'Running', 'Analyzed', 'Published'],
    },
    domain: { type: 'string', maxLength: 96 },
    search: { type: 'string', maxLength: 128 },
    limit: { type: 'integer', minimum: 1, maximum: 200 },
  },
});

const LIST_EXPERIMENTS_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalCount: { type: 'integer' },
    returnedCount: { type: 'integer' },
    activeExperimentId: { type: 'string' },
    experiments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          code: { type: 'string' },
          title: { type: 'string' },
          domain: { type: 'string' },
          status: { type: 'string' },
          hypothesis: { type: 'string' },
          independentVar: { type: 'string' },
          dependentVar: { type: 'string' },
          rowCount: { type: 'integer' },
          protocolCompleted: { type: 'integer' },
          protocolTotal: { type: 'integer' },
          updatedAt: { type: 'string' },
          quickStats: { type: 'object' },
        },
        required: [
          'id',
          'code',
          'title',
          'domain',
          'status',
          'hypothesis',
          'independentVar',
          'dependentVar',
          'rowCount',
          'protocolCompleted',
          'protocolTotal',
          'updatedAt',
          'quickStats',
        ],
      },
    },
  },
  required: ['totalCount', 'returnedCount', 'activeExperimentId', 'experiments'],
});

const GET_SUMMARY_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    experimentId: { type: 'string', maxLength: 96 },
    code: { type: 'string', maxLength: 32 },
  },
});

const GET_SUMMARY_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    code: { type: 'string' },
    title: { type: 'string' },
    domain: { type: 'string' },
    status: { type: 'string' },
    hypothesis: { type: 'string' },
    independentVar: { type: 'string' },
    dependentVar: { type: 'string' },
    controlCondition: { type: 'string' },
    protocolCompleted: { type: 'integer' },
    protocolTotal: { type: 'integer' },
    observations: { type: 'string' },
    findings: { type: 'string' },
    citationCount: { type: 'integer' },
    rowCount: { type: 'integer' },
    xColumn: { type: 'string' },
    yColumn: { type: 'string' },
    groupColumn: { type: ['string', 'null'] },
    yStats: { type: ['object', 'null'] },
    regression: { type: ['object', 'null'] },
    welchTTest: { type: ['object', 'null'] },
    updatedAt: { type: 'string' },
  },
  required: [
    'id',
    'code',
    'title',
    'domain',
    'status',
    'hypothesis',
    'independentVar',
    'dependentVar',
    'controlCondition',
    'protocolCompleted',
    'protocolTotal',
    'observations',
    'findings',
    'citationCount',
    'rowCount',
    'xColumn',
    'yColumn',
    'groupColumn',
    'yStats',
    'regression',
    'welchTTest',
    'updatedAt',
  ],
});

export const OPENSCIENCE_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: OPENSCIENCE_LIST_EXPERIMENTS_OP,
      displayName: 'List scientific experiments & quick stats',
      description:
        'List OpenScience workbench experiments with status, domain, hypothesis, protocol progress, and headline statistics (mean, SD, Pearson r, R², Welch p-value).',
      inputSchemaJson: LIST_EXPERIMENTS_INPUT_SCHEMA,
      outputSchemaJson: LIST_EXPERIMENTS_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
    {
      name: OPENSCIENCE_GET_SUMMARY_OP,
      displayName: 'Get experiment summary & statistical analysis',
      description:
        'Return full metadata, protocol progress, observations, findings, and exact descriptive, linear regression, and Welch two-sample t-test statistics for a specific or active experiment.',
      inputSchemaJson: GET_SUMMARY_INPUT_SCHEMA,
      outputSchemaJson: GET_SUMMARY_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

export function selectExperimentsListSnapshot(
  state: WorkbenchState,
  filter: ExperimentsListInput = {},
): ExperimentsListOutput {
  const domainNeedle = filter.domain?.trim().toLowerCase() ?? '';
  const searchNeedle = filter.search?.trim().toLowerCase() ?? '';
  const limit =
    typeof filter.limit === 'number' && Number.isFinite(filter.limit) && filter.limit > 0
      ? Math.min(200, Math.floor(filter.limit))
      : 50;

  const matched = state.experiments.filter((exp) => {
    if (filter.status && exp.status !== filter.status) return false;
    if (domainNeedle && !exp.domain.toLowerCase().includes(domainNeedle)) return false;
    if (searchNeedle) {
      const hay = `${exp.code} ${exp.title} ${exp.domain} ${exp.hypothesis} ${exp.observations} ${exp.findings}`.toLowerCase();
      if (!hay.includes(searchNeedle)) return false;
    }
    return true;
  });

  const sliced = matched.slice(0, limit);

  return {
    totalCount: matched.length,
    returnedCount: sliced.length,
    activeExperimentId: state.activeExperimentId,
    experiments: sliced.map((exp) => {
      const analysis = analyzeExperimentDataset(exp.dataset);
      return {
        id: exp.id,
        code: exp.code,
        title: exp.title,
        domain: exp.domain,
        status: exp.status,
        hypothesis: exp.hypothesis,
        independentVar: exp.independentVar,
        dependentVar: exp.dependentVar,
        rowCount: exp.dataset.rows.length,
        protocolCompleted: exp.protocol.filter((s) => s.done).length,
        protocolTotal: exp.protocol.length,
        updatedAt: exp.updatedAt,
        quickStats: {
          n: analysis.yStats?.n ?? 0,
          yMean: analysis.yStats ? Number(analysis.yStats.mean.toFixed(4)) : null,
          ySd: analysis.yStats ? Number(analysis.yStats.sd.toFixed(4)) : null,
          r: analysis.regression ? Number(analysis.regression.r.toFixed(4)) : null,
          rSquared: analysis.regression ? Number(analysis.regression.rSquared.toFixed(4)) : null,
          welchPValue: analysis.welchTTest ? Number(analysis.welchTTest.pValue.toFixed(6)) : null,
        },
      };
    }),
  };
}

export function selectExperimentSummarySnapshot(
  state: WorkbenchState,
  input: ExperimentGetSummaryInput = {},
): ExperimentGetSummaryOutput {
  let target: Experiment | undefined;
  if (input.experimentId?.trim()) {
    const idNeedle = input.experimentId.trim();
    target = state.experiments.find((e) => e.id === idNeedle);
  } else if (input.code?.trim()) {
    const codeNeedle = input.code.trim().toLowerCase();
    target = state.experiments.find((e) => e.code.toLowerCase() === codeNeedle);
  } else {
    target =
      state.experiments.find((e) => e.id === state.activeExperimentId) ?? state.experiments[0];
  }

  if (!target) {
    throw new Error('OPENSCIENCE_EXPERIMENT_NOT_FOUND');
  }

  const analysis = analyzeExperimentDataset(target.dataset);

  return {
    id: target.id,
    code: target.code,
    title: target.title,
    domain: target.domain,
    status: target.status,
    hypothesis: target.hypothesis,
    independentVar: target.independentVar,
    dependentVar: target.dependentVar,
    controlCondition: target.controlCondition,
    protocolCompleted: target.protocol.filter((s) => s.done).length,
    protocolTotal: target.protocol.length,
    observations: target.observations,
    findings: target.findings,
    citationCount: target.citationIds.length,
    rowCount: target.dataset.rows.length,
    xColumn: target.dataset.xColumn,
    yColumn: target.dataset.yColumn,
    groupColumn: target.dataset.groupColumn ?? null,
    yStats: analysis.yStats
      ? {
          n: analysis.yStats.n,
          mean: analysis.yStats.mean,
          median: analysis.yStats.median,
          sd: analysis.yStats.sd,
          sem: analysis.yStats.sem,
          min: analysis.yStats.min,
          max: analysis.yStats.max,
        }
      : null,
    regression: analysis.regression
      ? {
          n: analysis.regression.n,
          slope: analysis.regression.slope,
          intercept: analysis.regression.intercept,
          r: analysis.regression.r,
          rSquared: analysis.regression.rSquared,
        }
      : null,
    welchTTest: analysis.welchTTest
      ? {
          groupA: analysis.welchTTest.groupA,
          groupB: analysis.welchTTest.groupB,
          meanA: analysis.welchTTest.meanA,
          meanB: analysis.welchTTest.meanB,
          tStat: analysis.welchTTest.tStat,
          df: analysis.welchTTest.df,
          pValue: analysis.welchTTest.pValue,
          significant05: analysis.welchTTest.significant05,
          cohensD: analysis.welchTTest.cohensD,
        }
      : null,
    updatedAt: target.updatedAt,
  };
}

export function dispatchOpenScienceOperation(
  readState: () => WorkbenchState,
  operation: string,
  inputJson: string,
): unknown {
  let parsed: unknown = {};
  if (inputJson && inputJson.trim()) {
    try {
      parsed = JSON.parse(inputJson);
    } catch {
      throw new Error('OPENSCIENCE_INVALID_INPUT');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('OPENSCIENCE_INVALID_INPUT');
  }
  const obj = parsed as Record<string, unknown>;

  if (operation === OPENSCIENCE_LIST_EXPERIMENTS_OP) {
    const validStatuses = new Set(['Planned', 'Running', 'Analyzed', 'Published']);
    const status =
      typeof obj.status === 'string' && validStatuses.has(obj.status)
        ? (obj.status as ExperimentStatus)
        : undefined;
    return selectExperimentsListSnapshot(readState(), {
      status,
      domain: typeof obj.domain === 'string' ? obj.domain : undefined,
      search: typeof obj.search === 'string' ? obj.search : undefined,
      limit: typeof obj.limit === 'number' ? obj.limit : undefined,
    });
  }

  if (operation === OPENSCIENCE_GET_SUMMARY_OP) {
    return selectExperimentSummarySnapshot(readState(), {
      experimentId: typeof obj.experimentId === 'string' ? obj.experimentId : undefined,
      code: typeof obj.code === 'string' ? obj.code : undefined,
    });
  }

  throw new Error('OPENSCIENCE_UNSUPPORTED_OPERATION');
}

export async function serveOpenScienceIntegrationScope(
  provider: NimiAppIntegrationProvider,
  readState: () => WorkbenchState,
  signal: AbortSignal,
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: OPENSCIENCE_INTEGRATION_ID,
    displayName: OPENSCIENCE_DISPLAY_NAME,
    skill:
      'List OpenScience workbench experiments and retrieve detailed hypotheses, protocol status, and computed descriptive, regression, and Welch t-test statistics.',
    operations: [...OPENSCIENCE_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('OPENSCIENCE_TARGET_MISMATCH');
          }
          const payload = dispatchOpenScienceOperation(
            readState,
            call.operation,
            call.inputJson,
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^OPENSCIENCE_[A-Z_]+$/.test(cause.message)
              ? cause.message
              : 'OPENSCIENCE_OPERATION_FAILED';
        }
        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Resolves the integration provider directly from `scope.client.integration`
 * without importing runtime code from `@nimiplatform/sdk`.
 */
export function resolveIntegrationProviderFromScope(
  scope: NimiAppScope,
): NimiAppIntegrationProvider | null {
  const candidate = (
    scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
  ).integration;
  if (
    candidate &&
    typeof candidate.registerProvider === 'function' &&
    typeof candidate.unregisterProvider === 'function' &&
    typeof candidate.pollProvider === 'function' &&
    typeof candidate.completeProvider === 'function'
  ) {
    return candidate as NimiAppIntegrationProvider;
  }
  return null;
}

/**
 * Optional on-demand scope helper for integration operations.
 * Intentionally omits `action` in `requireNimiRuntime` per Nimi integration contract.
 */
export function requestIntegrationRuntimeScope(
  feature: string,
  silent: boolean = true,
): Promise<NimiRequireRuntimeResult> {
  return requireNimiRuntime({ feature, silent });
}

/**
 * Passively attaches to `<nimi-shell>` and serves `io.github.nimiplatform.openscience.experiments.v1`
 * whenever a connected Runtime scope provides `scope.client.integration`.
 */
export function attachOpenScienceIntegrationProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly readState?: () => WorkbenchState;
  } = {},
): () => void {
  const readState = options.readState ?? loadWorkbenchState;
  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const provider = resolveIntegrationProviderFromScope(scope);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveOpenScienceIntegrationScope(provider, readState, controller.signal)
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
