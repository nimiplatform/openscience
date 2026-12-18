import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileText,
  Info,
  ShieldAlert,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { SLOT_LAB_SCIENTIST, streamLabScientistTurn } from '@/lib/nimi-adapter';
import {
  buildExperimentDesignMessages,
  buildMethodsReviewMessages,
  parseExperimentDraft,
  parseMethodsReview,
  SAMPLE_RESEARCH_QUESTION,
  type ExperimentDraft,
  type ParsedMethodsReview,
} from '@/lib/nimi-scientist';
import { analyzeExperimentDataset, formatPValue, formatStatNumber } from '@/science/stats';
import type { Experiment } from '@/science/types';

interface AiLabScientistDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly activeExperiment: Experiment;
  readonly registerAbortHandler: (abortFn: (() => void) | null) => void;
  readonly onCreateFromDraft: (draft: ExperimentDraft) => void;
  readonly onApplyFindingsParagraph: (paragraph: string) => void;
}

type DrawerMode = 'design' | 'review';

export function AiLabScientistDrawer({
  open,
  onClose,
  activeExperiment,
  registerAbortHandler,
  onCreateFromDraft,
  onApplyFindingsParagraph,
}: AiLabScientistDrawerProps) {
  const [mode, setMode] = useState<DrawerMode>('design');

  // Mode 1: Research Question -> Structured Experiment & Protocol Designer
  const [questionInput, setQuestionInput] = useState('');
  const [rawDesignOutput, setRawDesignOutput] = useState('');
  const [parsedDraft, setParsedDraft] = useState<ExperimentDraft | null>(null);
  const [createdNotice, setCreatedNotice] = useState<string | null>(null);

  // Mode 2: Statistical Findings & Methods Reviewer
  const [reviewFocus, setReviewFocus] = useState('');
  const [rawReviewOutput, setRawReviewOutput] = useState('');
  const [parsedReview, setParsedReview] = useState<ParsedMethodsReview | null>(null);
  const [appliedFindingsNotice, setAppliedFindingsNotice] = useState(false);

  const [streaming, setStreaming] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cancelInFlight = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  useEffect(() => {
    registerAbortHandler(cancelInFlight);
    return () => {
      cancelInFlight();
      registerAbortHandler(null);
    };
  }, [registerAbortHandler]);

  if (!open) return null;

  const analysis = analyzeExperimentDataset(activeExperiment.dataset);

  const handleGenerateExperiment = async () => {
    if (!questionInput.trim()) {
      setErrorMessage('Describe a scientific research question or pilot study first.');
      return;
    }

    cancelInFlight();
    setErrorMessage(null);
    setCreatedNotice(null);
    setRawDesignOutput('');
    setParsedDraft(null);

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    const messages = buildExperimentDesignMessages(questionInput);
    const result = await streamLabScientistTurn({
      feature: 'AI Lab Scientist & Protocol Designer',
      messages,
      signal: controller.signal,
      onDelta: (_chunk, fullText) => {
        setRawDesignOutput(fullText);
      },
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
    }
    setStreaming(false);

    if (result.status === 'completed') {
      setRawDesignOutput(result.text);
      const checked = parseExperimentDraft(result.text);
      if (checked.ok) {
        setParsedDraft(checked.draft);
      } else {
        setErrorMessage(checked.error);
      }
    } else if (result.status === 'connection-required') {
      setErrorMessage(
        'Connect to Nimi PC and choose a model for the lab_scientist slot in Nimi Center to generate structured experiments.',
      );
    } else if (result.status === 'failed') {
      setErrorMessage(result.message);
    }
  };

  const handleCreateExperiment = () => {
    if (!parsedDraft) return;
    onCreateFromDraft(parsedDraft);
    setCreatedNotice(`Created experiment "${parsedDraft.title}" in your live workbench.`);
    setParsedDraft(null);
    setRawDesignOutput('');
    setQuestionInput('');
    setErrorMessage(null);
  };

  const handleRunMethodsReview = async () => {
    cancelInFlight();
    setErrorMessage(null);
    setRawReviewOutput('');
    setParsedReview(null);
    setAppliedFindingsNotice(false);

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    const messages = buildMethodsReviewMessages(activeExperiment, analysis, reviewFocus);
    const result = await streamLabScientistTurn({
      feature: 'AI Statistical Findings & Methods Reviewer',
      messages,
      signal: controller.signal,
      onDelta: (_chunk, fullText) => {
        setRawReviewOutput(fullText);
      },
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
    }
    setStreaming(false);

    if (result.status === 'completed') {
      setRawReviewOutput(result.text);
      setParsedReview(parseMethodsReview(result.text));
    } else if (result.status === 'connection-required') {
      setErrorMessage(
        'Connect to Nimi PC and choose a model for the lab_scientist slot in Nimi Center to review experiment statistics.',
      );
    } else if (result.status === 'failed') {
      setErrorMessage(result.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="AI Lab Scientist & Protocol Designer"
    >
      <div
        data-testid="sci-ai-drawer"
        className="flex h-full w-full max-w-xl flex-col border-l"
        style={{
          backgroundColor: 'var(--sci-surface)',
          borderColor: 'var(--sci-border)',
          boxShadow: 'var(--sci-shadow-overlay)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: 'var(--sci-border)' }}
        >
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" style={{ color: 'var(--sci-accent)' }} />
              <h2 className="text-sm font-semibold" style={{ color: 'var(--sci-fg)' }}>
                AI Lab Scientist &amp; Protocol Designer
              </h2>
            </div>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--sci-muted)' }}>
              On-demand Nimi Runtime assistance grounded in your experimental design and live statistics.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--sci-muted)' }}
            aria-label="Close AI Lab Scientist & Protocol Designer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Model Selector Pill (mounted ONLY inside this drawer) */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5"
          style={{
            borderColor: 'var(--sci-border)',
            backgroundColor: 'var(--sci-subtle)',
          }}
        >
          <span className="text-xs font-medium" style={{ color: 'var(--sci-muted)' }}>
            Lab Scientist Model Slot
          </span>
          <nimi-model-pill slot-id={SLOT_LAB_SCIENTIST}></nimi-model-pill>
        </div>

        {/* Mode Switcher */}
        <div className="border-b px-5 py-3" style={{ borderColor: 'var(--sci-border)' }}>
          <div
            className="grid grid-cols-2 gap-1 rounded-lg p-1"
            style={{ backgroundColor: 'var(--sci-subtle)' }}
          >
            <button
              type="button"
              data-testid="sci-ai-mode-design"
              onClick={() => {
                setMode('design');
                setErrorMessage(null);
              }}
              className="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: mode === 'design' ? 'var(--sci-surface-elevated)' : 'transparent',
                color: mode === 'design' ? 'var(--sci-fg)' : 'var(--sci-muted)',
                boxShadow: mode === 'design' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              Question → Protocol
            </button>
            <button
              type="button"
              data-testid="sci-ai-mode-review"
              onClick={() => {
                setMode('review');
                setErrorMessage(null);
              }}
              className="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: mode === 'review' ? 'var(--sci-surface-elevated)' : 'transparent',
                color: mode === 'review' ? 'var(--sci-fg)' : 'var(--sci-muted)',
                boxShadow: mode === 'review' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              Findings &amp; Methods Review
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          {errorMessage && (
            <div
              data-testid="sci-ai-error"
              className="sci-pill-rose flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-xs font-medium"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {mode === 'design' ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
                    Describe a Research Question or Pilot Study
                  </span>
                  <button
                    type="button"
                    data-testid="sci-ai-sample-btn"
                    onClick={() => {
                      setQuestionInput(SAMPLE_RESEARCH_QUESTION);
                      setErrorMessage(null);
                      setCreatedNotice(null);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold hover:underline"
                    style={{ color: 'var(--sci-accent)' }}
                  >
                    <FileText className="h-3 w-3" />
                    Insert sample question
                  </button>
                </div>
                <textarea
                  rows={4}
                  data-testid="sci-ai-input"
                  value={questionInput}
                  onChange={(e) => setQuestionInput(e.target.value)}
                  placeholder="e.g. Does blue-light wavelength (450 nm) vs red-light control (660 nm) reduce Arabidopsis seedling hypocotyl elongation across 10–120 umol/m2/s?"
                  className="sci-input w-full rounded-lg p-3 text-xs leading-relaxed"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="sci-ai-generate-btn"
                  disabled={streaming}
                  onClick={() => void handleGenerateExperiment()}
                  className="sci-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {streaming ? 'Designing Protocol...' : 'Design Experiment & Protocol'}
                </button>
                {streaming && (
                  <button
                    type="button"
                    onClick={cancelInFlight}
                    className="sci-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-medium"
                  >
                    <Square className="h-3 w-3" />
                    Stop
                  </button>
                )}
              </div>

              {createdNotice && (
                <div className="sci-pill-emerald flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-xs font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{createdNotice}</span>
                </div>
              )}

              {streaming && rawDesignOutput && !parsedDraft && (
                <pre
                  className="sci-mono overflow-x-auto rounded-lg p-3 text-[11px] whitespace-pre-wrap"
                  style={{
                    backgroundColor: 'var(--sci-subtle)',
                    color: 'var(--sci-muted)',
                  }}
                >
                  {rawDesignOutput}
                </pre>
              )}

              {parsedDraft && (
                <div
                  className="space-y-3 rounded-xl p-4"
                  style={{
                    backgroundColor: 'var(--sci-surface-elevated)',
                    border: '1.5px solid var(--sci-accent)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold" style={{ color: 'var(--sci-fg)' }}>
                      Structured Experiment Draft
                    </span>
                    <span className="sci-pill-teal rounded-full px-2 py-0.5 text-[10px] font-semibold">
                      {parsedDraft.domain}
                    </span>
                  </div>

                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--sci-fg)' }}>
                      {parsedDraft.title}
                    </div>
                    <p className="mt-1 leading-relaxed" style={{ color: 'var(--sci-muted)' }}>
                      <strong style={{ color: 'var(--sci-fg)' }}>Hypothesis:</strong>{' '}
                      {parsedDraft.hypothesis}
                    </p>
                  </div>

                  <div
                    className="grid gap-2 rounded-lg p-2.5 text-[11px]"
                    style={{ backgroundColor: 'var(--sci-subtle)' }}
                  >
                    <div>
                      <span className="font-semibold">Independent Var:</span>{' '}
                      {parsedDraft.independentVar}
                    </div>
                    <div>
                      <span className="font-semibold">Dependent Var:</span>{' '}
                      {parsedDraft.dependentVar}
                    </div>
                    <div>
                      <span className="font-semibold">Control:</span>{' '}
                      {parsedDraft.controlCondition}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--sci-muted)' }}>
                      Protocol Steps ({parsedDraft.protocol.length})
                    </div>
                    <ol className="list-decimal space-y-1 pl-4 leading-relaxed" style={{ color: 'var(--sci-fg)' }}>
                      {parsedDraft.protocol.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-semibold" style={{ color: 'var(--sci-muted)' }}>
                      Columns:
                    </span>
                    {parsedDraft.columns.map((col) => (
                      <span
                        key={col.key}
                        className="sci-mono rounded px-2 py-0.5 text-[10.5px]"
                        style={{
                          backgroundColor: 'var(--sci-subtle)',
                          color: 'var(--sci-fg)',
                        }}
                      >
                        {col.label}
                        {col.unit ? ` (${col.unit})` : ''}
                      </span>
                    ))}
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setParsedDraft(null);
                        setErrorMessage(null);
                      }}
                      className="sci-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      data-testid="sci-ai-create-btn"
                      onClick={handleCreateExperiment}
                      className="sci-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Create Experiment
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Grounded Active Experiment Stats Summary */}
              <div
                className="rounded-lg p-3.5"
                style={{
                  backgroundColor: 'var(--sci-subtle)',
                  border: '1px solid var(--sci-border)',
                }}
              >
                <div className="font-semibold" style={{ color: 'var(--sci-fg)' }}>
                  {activeExperiment.code}: {activeExperiment.title}
                </div>
                <div
                  className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 sci-mono text-[11px]"
                  style={{ color: 'var(--sci-muted)' }}
                >
                  <span>n = {analysis.yStats?.n ?? 0}</span>
                  <span>
                    Mean ± SD ={' '}
                    {analysis.yStats
                      ? `${formatStatNumber(analysis.yStats.mean, 2)} ± ${formatStatNumber(analysis.yStats.sd, 2)}`
                      : '—'}
                  </span>
                  <span>r = {formatStatNumber(analysis.regression?.r, 3)}</span>
                  <span>R² = {formatStatNumber(analysis.regression?.rSquared, 3)}</span>
                  {analysis.welchTTest && (
                    <span>
                      t = {formatStatNumber(analysis.welchTTest.tStat, 2)} (p ={' '}
                      {formatPValue(analysis.welchTTest.pValue)})
                    </span>
                  )}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
                  Optional Review Focus
                </span>
                <input
                  type="text"
                  value={reviewFocus}
                  onChange={(e) => setReviewFocus(e.target.value)}
                  placeholder="e.g. Check nonlinear saturation bias, statistical power, and draft a Results paragraph"
                  className="sci-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="sci-ai-review-btn"
                  disabled={streaming}
                  onClick={() => void handleRunMethodsReview()}
                  className="sci-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {streaming ? 'Reviewing Findings...' : 'Review Stats & Draft Results'}
                </button>
                {streaming && (
                  <button
                    type="button"
                    onClick={cancelInFlight}
                    className="sci-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-medium"
                  >
                    <Square className="h-3 w-3" />
                    Stop
                  </button>
                )}
              </div>

              {streaming && rawReviewOutput && !parsedReview && (
                <pre
                  className="sci-mono overflow-x-auto rounded-lg p-3 text-[11px] whitespace-pre-wrap"
                  style={{
                    backgroundColor: 'var(--sci-subtle)',
                    color: 'var(--sci-muted)',
                  }}
                >
                  {rawReviewOutput}
                </pre>
              )}

              {parsedReview && (
                <div className="space-y-3">
                  {parsedReview.resultsParagraph && (
                    <div
                      className="rounded-xl p-4 space-y-2.5"
                      style={{
                        backgroundColor: 'var(--sci-surface-elevated)',
                        border: '1px solid var(--sci-border)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--sci-accent)' }}>
                          Draft Results Paragraph
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onApplyFindingsParagraph(parsedReview.resultsParagraph);
                            setAppliedFindingsNotice(true);
                          }}
                          className="sci-btn-secondary inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold"
                        >
                          <ClipboardCheck className="h-3 w-3" />
                          {appliedFindingsNotice ? 'Copied to Findings' : 'Copy into Findings'}
                        </button>
                      </div>
                      <p className="leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--sci-fg)' }}>
                        {parsedReview.resultsParagraph}
                      </p>
                    </div>
                  )}

                  {parsedReview.findings.length > 0 && (
                    <div className="space-y-2.5">
                      <div
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--sci-muted)' }}
                      >
                        Methodological &amp; Statistical Critique
                      </div>
                      {parsedReview.findings.map((finding, idx) => {
                        const badgeClass =
                          finding.severity === 'high'
                            ? 'sci-pill-rose'
                            : finding.severity === 'medium'
                              ? 'sci-pill-amber'
                              : 'sci-pill-teal';
                        const Icon =
                          finding.severity === 'high'
                            ? ShieldAlert
                            : finding.severity === 'medium'
                              ? AlertTriangle
                              : Info;
                        return (
                          <div
                            key={finding.title + idx}
                            className="rounded-lg p-3.5"
                            style={{
                              backgroundColor: 'var(--sci-surface-elevated)',
                              border: '1px solid var(--sci-border)',
                            }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--sci-fg)' }}>
                                <Icon className="h-4 w-4 shrink-0" style={{ color: 'var(--sci-accent)' }} />
                                <span>{finding.title}</span>
                              </div>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${badgeClass}`}
                              >
                                {finding.category}
                              </span>
                            </div>
                            <p className="mt-1.5 leading-relaxed" style={{ color: 'var(--sci-muted)' }}>
                              {finding.detail}
                            </p>
                            {finding.recommendation && (
                              <div
                                className="mt-2 rounded px-2.5 py-1.5 font-medium"
                                style={{
                                  backgroundColor: 'var(--sci-subtle)',
                                  color: 'var(--sci-fg)',
                                }}
                              >
                                Recommendation: {finding.recommendation}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Informational Notice Footer */}
        <div
          className="border-t px-5 py-3 text-[11px]"
          style={{
            borderColor: 'var(--sci-border)',
            backgroundColor: 'var(--sci-subtle)',
            color: 'var(--sci-muted)',
          }}
        >
          AI-generated protocols and statistical reviews are scientific drafting aids only. Independently verify safety, experimental controls, and statistical assumptions before laboratory execution.
        </div>
      </div>
    </div>
  );
}
