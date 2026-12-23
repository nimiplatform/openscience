import {
  isNimiConnectionRequiredResult,
  requireNimiRuntime,
  type NimiRequireRuntimeBlockedResult,
} from '@nimiplatform/app-shell';
import type { NimiLocalAppTextMessage } from '@nimiplatform/sdk';
import type { OpenScienceWorkspaceSnapshot } from './openscience-api.js';

export const LAB_SCIENTIST_SLOT_ID = 'lab_scientist';

export type AssistantTaskMode = 'protocol' | 'review' | 'synthesize';

export type AssistantRunResult =
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'canceled'; readonly text: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly text: string };

export interface AssistantPromptContext {
  readonly mode: AssistantTaskMode;
  readonly snapshot: OpenScienceWorkspaceSnapshot;
  readonly userPrompt: string;
}

export interface ProposedExperimentSpec {
  readonly name: string;
  readonly config: Record<string, unknown>;
}

/**
 * Extracts a structured experiment run JSON payload from an AI response if present,
 * enabling one-click logging into OpenScience's real SQLite experiment tracker.
 */
export function extractProposedExperiment(text: string): ProposedExperimentSpec | null {
  const fencedMatches = Array.from(text.matchAll(/```json\s*\r?\n([\s\S]*?)```/giu));
  for (const match of fencedMatches) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as { name?: unknown; config?: unknown };
      if (typeof parsed.name === 'string' && parsed.name.trim().length > 0 && parsed.name.trim().length <= 200) {
        const config = parsed.config && typeof parsed.config === 'object' && !Array.isArray(parsed.config)
          ? (parsed.config as Record<string, unknown>)
          : {};
        return { name: parsed.name.trim(), config };
      }
    } catch {
      // Try next block.
    }
  }
  return null;
}

export function buildAssistantMessages(ctx: AssistantPromptContext): NimiLocalAppTextMessage[] {
  const runLines = ctx.snapshot.runs.length > 0
    ? ctx.snapshot.runs.slice(0, 20).map(
      (r) => `- ${r.name} (id=${r.id}, status=${r.status}, points=${r.points ?? 0}, config=${JSON.stringify(r.config ?? {})})`,
    )
    : ['(No tracked experiment runs recorded yet)'];

  const sessionLines = ctx.snapshot.sessions.length > 0
    ? ctx.snapshot.sessions.slice(0, 15).map((s) => `- ${s.title} (${s.id})`)
    : ['(No research sessions recorded yet)'];

  const modeInstructions: Record<AssistantTaskMode, string> = {
    protocol: [
      'Design a clear, falsifiable experimental protocol with controls, variables, success criteria, and statistical analysis plan.',
      'Include a ```json block with {"name": "<concise-run-slug>", "config": { ...parameters... }} so the researcher can log the run directly into OpenScience.',
    ].join('\n'),
    review: [
      'Critically review the tracked experiment runs and parameters for confounding variables, sample-size limitations, statistical pitfalls, and reproducibility gaps.',
      'Stay strictly grounded in the real workspace runs provided below; never fabricate measurements.',
    ].join('\n'),
    synthesize: [
      'Draft a concise Methods & Findings synthesis summarizing the workspace sessions and tracked experiment runs, highlighting what is verified versus what still requires additional experimental evidence.',
    ].join('\n'),
  };

  const systemLines = [
    'You are the OpenScience AI Research Assistant running inside the user\'s local OpenScience workbench.',
    modeInstructions[ctx.mode],
    '',
    `Workspace: OpenScience v${ctx.snapshot.version}, project=${ctx.snapshot.project?.id ?? 'uninitialized'}, ${ctx.snapshot.sessions.length} session(s), ${ctx.snapshot.runs.length} tracked run(s).`,
    '',
    'Tracked Experiment Runs:',
    ...runLines,
    '',
    'Research Sessions:',
    ...sessionLines,
  ];

  return [
    { role: 'system', text: systemLines.join('\n') },
    { role: 'user', text: ctx.userPrompt.trim() },
  ];
}

export async function runAssistantStream(options: {
  readonly context: AssistantPromptContext;
  readonly signal?: AbortSignal;
  readonly onDelta?: (accumulatedText: string) => void;
  readonly requireRuntime?: typeof requireNimiRuntime;
}): Promise<AssistantRunResult> {
  const requireRuntime = options.requireRuntime ?? requireNimiRuntime;
  const featureLabel: Record<AssistantTaskMode, string> = {
    protocol: 'Experimental Protocol Design',
    review: 'Experiment & Methods Review',
    synthesize: 'Research Findings Synthesis',
  };

  const runtimeResult = await requireRuntime({
    feature: featureLabel[options.context.mode],
    action: 'ai',
    slotId: LAB_SCIENTIST_SLOT_ID,
  });

  if (isNimiConnectionRequiredResult(runtimeResult)) {
    return { status: 'connection-required', blocked: runtimeResult };
  }
  if (!runtimeResult.ok) {
    return { status: 'failed', message: 'Nimi Runtime is currently unavailable.', text: '' };
  }

  const { scope } = runtimeResult;
  if (options.signal?.aborted || scope.signal.aborted) {
    return { status: 'canceled', text: '' };
  }

  const messages = buildAssistantMessages(options.context);
  const stream = await scope.client.ai.text.streamTurn({
    selection: { slotId: LAB_SCIENTIST_SLOT_ID },
    messages,
    temperature: options.context.mode === 'protocol' ? 0.25 : 0.2,
    maxTokens: 2048,
  });

  let accumulated = '';
  let canceled = false;

  const cancelStream = (): void => {
    if (canceled) return;
    canceled = true;
    void Promise.resolve(stream.cancel()).catch(() => undefined);
  };

  options.signal?.addEventListener('abort', cancelStream, { once: true });
  scope.signal.addEventListener('abort', cancelStream, { once: true });

  try {
    for await (const event of stream) {
      if (canceled || options.signal?.aborted || scope.signal.aborted) {
        cancelStream();
        return { status: 'canceled', text: accumulated };
      }
      if (event.type === 'delta') {
        accumulated += event.text;
        options.onDelta?.(accumulated);
      } else if (event.type === 'failed') {
        return {
          status: 'failed',
          message: event.actionHint || event.reasonCode || 'AI generation failed.',
          text: accumulated,
        };
      } else if (event.type === 'completed') {
        break;
      }
    }
    if (canceled || options.signal?.aborted || scope.signal.aborted) {
      return { status: 'canceled', text: accumulated };
    }
    return { status: 'completed', text: accumulated };
  } catch (error) {
    if (canceled || options.signal?.aborted || scope.signal.aborted) {
      return { status: 'canceled', text: accumulated };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : 'AI generation failed.',
      text: accumulated,
    };
  } finally {
    options.signal?.removeEventListener('abort', cancelStream);
    scope.signal.removeEventListener('abort', cancelStream);
  }
}
