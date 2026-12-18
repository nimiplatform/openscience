import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckSquare,
  Download,
  FlaskConical,
  Plus,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { analyzeExperimentDataset, formatPValue, formatStatNumber } from '@/science/stats';
import type { Citation, Experiment, ExperimentStatus } from '@/science/types';

interface ExperimentsViewProps {
  readonly experiments: readonly Experiment[];
  readonly activeExperiment: Experiment;
  readonly citations: readonly Citation[];
  readonly onSelectExperiment: (id: string) => void;
  readonly onUpdateExperiment: (updated: Experiment) => void;
  readonly onCreateExperiment: (input: {
    title: string;
    domain: string;
    hypothesis: string;
    independentVar: string;
    dependentVar: string;
    controlCondition: string;
  }) => void;
  readonly onDeleteExperiment: (id: string) => void;
  readonly onOpenDataStudio: () => void;
}

const ALL_STATUSES: readonly ExperimentStatus[] = [
  'Planned',
  'Running',
  'Analyzed',
  'Published',
];

const STATUS_BADGE: Record<ExperimentStatus, string> = {
  Planned: 'sci-pill-indigo',
  Running: 'sci-pill-amber',
  Analyzed: 'sci-pill-teal',
  Published: 'sci-pill-emerald',
};

export function ExperimentsView({
  experiments,
  activeExperiment,
  citations,
  onSelectExperiment,
  onUpdateExperiment,
  onCreateExperiment,
  onDeleteExperiment,
  onOpenDataStudio,
}: ExperimentsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | ExperimentStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [newStepText, setNewStepText] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftDomain, setDraftDomain] = useState('Biochemistry');
  const [draftHypothesis, setDraftHypothesis] = useState('');
  const [draftIv, setDraftIv] = useState('');
  const [draftDv, setDraftDv] = useState('');
  const [draftControl, setDraftControl] = useState('');

  const analysis = analyzeExperimentDataset(activeExperiment.dataset);

  const filteredExperiments = experiments.filter((exp) => {
    if (statusFilter !== 'All' && exp.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${exp.code} ${exp.title} ${exp.domain} ${exp.hypothesis}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const touch = (patch: Partial<Experiment>) => {
    onUpdateExperiment({
      ...activeExperiment,
      ...patch,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleToggleStep = (stepId: string) => {
    touch({
      protocol: activeExperiment.protocol.map((step) =>
        step.id === stepId ? { ...step, done: !step.done } : step,
      ),
    });
  };

  const handleAddStep = () => {
    const trimmed = newStepText.trim();
    if (!trimmed) return;
    touch({
      protocol: [
        ...activeExperiment.protocol,
        { id: `step-${Date.now()}`, text: trimmed, done: false },
      ],
    });
    setNewStepText('');
  };

  const handleDeleteStep = (stepId: string) => {
    touch({
      protocol: activeExperiment.protocol.filter((s) => s.id !== stepId),
    });
  };

  const handleToggleCitation = (citationId: string) => {
    const has = activeExperiment.citationIds.includes(citationId);
    touch({
      citationIds: has
        ? activeExperiment.citationIds.filter((id) => id !== citationId)
        : [...activeExperiment.citationIds, citationId],
    });
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftHypothesis.trim()) return;
    onCreateExperiment({
      title: draftTitle.trim(),
      domain: draftDomain.trim() || 'General Science',
      hypothesis: draftHypothesis.trim(),
      independentVar: draftIv.trim() || 'Treatment Level',
      dependentVar: draftDv.trim() || 'Measured Outcome',
      controlCondition: draftControl.trim() || 'Matched baseline control',
    });
    setDraftTitle('');
    setDraftHypothesis('');
    setDraftIv('');
    setDraftDv('');
    setDraftControl('');
    setShowCreateForm(false);
  };

  const handleExportReport = () => {
    const payload = {
      experiment: activeExperiment,
      computedStatistics: analysis,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeExperiment.code.toLowerCase()}-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const completedSteps = activeExperiment.protocol.filter((s) => s.done).length;
  const totalSteps = activeExperiment.protocol.length;
  const progressPct = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Registry Filter Strip */}
      <div className="sci-card rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
                style={{ color: 'var(--sci-dim)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search experiments or hypotheses..."
                className="sci-input w-64 rounded-lg py-1.5 pr-3 pl-8 text-xs"
              />
            </div>

            <div
              className="inline-flex flex-wrap rounded-lg p-0.5 text-[11px]"
              style={{ backgroundColor: 'var(--sci-subtle)' }}
            >
              {(['All', ...ALL_STATUSES] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className="rounded-md px-2.5 py-1 font-semibold transition-colors"
                  style={{
                    backgroundColor:
                      statusFilter === status ? 'var(--sci-surface-elevated)' : 'transparent',
                    color: statusFilter === status ? 'var(--sci-fg)' : 'var(--sci-muted)',
                  }}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="sci-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            New Experiment
          </button>
        </div>

        {/* Inline New Experiment Form */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="mt-4 space-y-3 rounded-lg border p-4"
            style={{
              backgroundColor: 'var(--sci-table-even)',
              borderColor: 'var(--sci-border)',
            }}
          >
            <div className="text-xs font-semibold" style={{ color: 'var(--sci-fg)' }}>
              Register New Experiment
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--sci-muted)' }}>Experiment Title *</span>
                <input
                  required
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="e.g. Catalase Thermal Denaturation Assay"
                  className="sci-input w-full rounded-lg px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--sci-muted)' }}>Scientific Domain</span>
                <input
                  type="text"
                  value={draftDomain}
                  onChange={(e) => setDraftDomain(e.target.value)}
                  placeholder="Biochemistry, Materials Physics, Neuroscience..."
                  className="sci-input w-full rounded-lg px-3 py-1.5 text-xs"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs">
              <span style={{ color: 'var(--sci-muted)' }}>Falsifiable Hypothesis *</span>
              <textarea
                required
                rows={2}
                value={draftHypothesis}
                onChange={(e) => setDraftHypothesis(e.target.value)}
                placeholder="State the directional prediction and measurable outcome..."
                className="sci-input w-full rounded-lg p-2.5 text-xs"
              />
            </label>
            <div className="grid gap-3 md:grid-cols-3">
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--sci-muted)' }}>Independent Variable</span>
                <input
                  type="text"
                  value={draftIv}
                  onChange={(e) => setDraftIv(e.target.value)}
                  placeholder="e.g. Incubation Temp (C)"
                  className="sci-input w-full rounded-lg px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--sci-muted)' }}>Dependent Variable</span>
                <input
                  type="text"
                  value={draftDv}
                  onChange={(e) => setDraftDv(e.target.value)}
                  placeholder="e.g. O2 Evolution Rate (mL/min)"
                  className="sci-input w-full rounded-lg px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span style={{ color: 'var(--sci-muted)' }}>Control Condition</span>
                <input
                  type="text"
                  value={draftControl}
                  onChange={(e) => setDraftControl(e.target.value)}
                  placeholder="e.g. Unheated enzyme at 25 C"
                  className="sci-input w-full rounded-lg px-3 py-1.5 text-xs"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="sci-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="sci-btn-primary rounded-lg px-4 py-1.5 text-xs font-semibold"
              >
                Create Experiment
              </button>
            </div>
          </form>
        )}

        {/* Experiment Cards Strip */}
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {filteredExperiments.map((exp) => {
            const selected = exp.id === activeExperiment.id;
            const expAnalysis = analyzeExperimentDataset(exp.dataset);
            const doneCount = exp.protocol.filter((s) => s.done).length;
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() => onSelectExperiment(exp.id)}
                className="rounded-xl p-3.5 text-left transition-all"
                style={{
                  backgroundColor: selected
                    ? 'var(--sci-accent-soft)'
                    : 'var(--sci-table-even)',
                  border: selected
                    ? '1.5px solid var(--sci-accent)'
                    : '1px solid var(--sci-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="sci-mono text-[11px] font-bold" style={{ color: 'var(--sci-accent)' }}>
                    {exp.code}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[exp.status]}`}
                  >
                    {exp.status}
                  </span>
                </div>
                <div className="mt-1.5 line-clamp-1 text-xs font-semibold" style={{ color: 'var(--sci-fg)' }}>
                  {exp.title}
                </div>
                <div className="mt-0.5 text-[11px]" style={{ color: 'var(--sci-muted)' }}>
                  {exp.domain}
                </div>
                <div
                  className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t pt-2 sci-mono text-[10.5px]"
                  style={{ borderColor: 'var(--sci-border)', color: 'var(--sci-muted)' }}
                >
                  <span>n = {exp.dataset.rows.length}</span>
                  <span>
                    Steps {doneCount}/{exp.protocol.length}
                  </span>
                  <span>
                    r = {formatStatNumber(expAnalysis.regression?.r, 2)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Experiment Workbench Editor */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left 2 cols: Hypothesis, Variables, Protocol, Observations & Findings */}
        <div className="space-y-5 lg:col-span-2">
          <div className="sci-card rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4" style={{ color: 'var(--sci-accent)' }} />
                <span className="sci-mono text-xs font-bold" style={{ color: 'var(--sci-accent)' }}>
                  {activeExperiment.code}
                </span>
                <span className="text-xs" style={{ color: 'var(--sci-dim)' }}>
                  · Updated {activeExperiment.updatedAt}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Experiment lifecycle status"
                  value={activeExperiment.status}
                  onChange={(e) => touch({ status: e.target.value as ExperimentStatus })}
                  className="sci-input rounded-lg px-2.5 py-1 text-xs font-semibold"
                >
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleExportReport}
                  className="sci-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export JSON
                </button>
                {experiments.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteExperiment(activeExperiment.id)}
                    aria-label="Delete experiment"
                    className="sci-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <label className="block space-y-1 text-xs md:col-span-2">
                <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
                  Title
                </span>
                <input
                  type="text"
                  value={activeExperiment.title}
                  onChange={(e) => touch({ title: e.target.value })}
                  className="sci-input w-full rounded-lg px-3 py-2 text-sm font-semibold"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
                  Domain
                </span>
                <input
                  type="text"
                  value={activeExperiment.domain}
                  onChange={(e) => touch({ domain: e.target.value })}
                  className="sci-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
                Falsifiable Hypothesis
              </span>
              <textarea
                rows={3}
                value={activeExperiment.hypothesis}
                onChange={(e) => touch({ hypothesis: e.target.value })}
                className="sci-input w-full rounded-lg p-3 text-xs leading-relaxed"
              />
            </label>

            <div className="grid gap-3 md:grid-cols-3">
              <label className="block space-y-1 text-xs">
                <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
                  Independent Variable (X)
                </span>
                <input
                  type="text"
                  value={activeExperiment.independentVar}
                  onChange={(e) => touch({ independentVar: e.target.value })}
                  className="sci-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
                  Dependent Variable (Y)
                </span>
                <input
                  type="text"
                  value={activeExperiment.dependentVar}
                  onChange={(e) => touch({ dependentVar: e.target.value })}
                  className="sci-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
                  Control Condition
                </span>
                <input
                  type="text"
                  value={activeExperiment.controlCondition}
                  onChange={(e) => touch({ controlCondition: e.target.value })}
                  className="sci-input w-full rounded-lg px-2.5 py-1.5 text-xs"
                />
              </label>
            </div>
          </div>

          {/* Protocol Checklist */}
          <div className="sci-card rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold" style={{ color: 'var(--sci-fg)' }}>
                  Protocol Checklist
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--sci-muted)' }}>
                  {completedSteps} of {totalSteps} steps completed ({progressPct}%)
                </p>
              </div>
              <div
                className="h-2 w-28 overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--sci-subtle)' }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: 'var(--sci-accent)',
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              {activeExperiment.protocol.map((step, idx) => (
                <div
                  key={step.id}
                  className="flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-xs"
                  style={{
                    backgroundColor: step.done ? 'var(--sci-table-even)' : 'var(--sci-surface)',
                    borderColor: 'var(--sci-border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleStep(step.id)}
                    className="flex flex-1 items-start gap-2.5 text-left"
                  >
                    {step.done ? (
                      <CheckSquare
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: 'var(--sci-accent)' }}
                      />
                    ) : (
                      <Square
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: 'var(--sci-dim)' }}
                      />
                    )}
                    <span
                      className={step.done ? 'line-through opacity-70' : ''}
                      style={{ color: 'var(--sci-fg)' }}
                    >
                      <span className="sci-mono mr-1.5 font-semibold" style={{ color: 'var(--sci-muted)' }}>
                        {idx + 1}.
                      </span>
                      {step.text}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteStep(step.id)}
                    aria-label={`Remove protocol step ${idx + 1}`}
                    className="rounded p-1 opacity-60 hover:opacity-100"
                    style={{ color: 'var(--sci-muted)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newStepText}
                onChange={(e) => setNewStepText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddStep();
                  }
                }}
                placeholder="Add a numbered experimental procedure step..."
                className="sci-input flex-1 rounded-lg px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleAddStep}
                className="sci-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Step
              </button>
            </div>
          </div>

          {/* Observations & Findings */}
          <div className="sci-card rounded-xl p-5 grid gap-4 md:grid-cols-2">
            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold" style={{ color: 'var(--sci-fg)' }}>
                Lab Observations &amp; Anomalies
              </span>
              <textarea
                rows={5}
                value={activeExperiment.observations}
                onChange={(e) => touch({ observations: e.target.value })}
                placeholder="Record bench notes, instrument drift, sample appearance, or protocol deviations..."
                className="sci-input w-full rounded-lg p-3 text-xs leading-relaxed"
              />
            </label>
            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold" style={{ color: 'var(--sci-fg)' }}>
                Findings &amp; Results Summary
              </span>
              <textarea
                rows={5}
                value={activeExperiment.findings}
                onChange={(e) => touch({ findings: e.target.value })}
                placeholder="Summarize quantitative findings, hypothesis support, and next experimental iteration..."
                className="sci-input w-full rounded-lg p-3 text-xs leading-relaxed"
              />
            </label>
          </div>
        </div>

        {/* Right col: Live Quantitative Snapshot + Linked Literature */}
        <div className="space-y-5">
          <div className="sci-card rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold" style={{ color: 'var(--sci-fg)' }}>
                Computed Data Snapshot
              </h3>
              <span className="sci-mono text-[11px]" style={{ color: 'var(--sci-muted)' }}>
                n = {analysis.yStats?.n ?? 0}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div
                className="rounded-lg p-2.5"
                style={{ backgroundColor: 'var(--sci-table-even)' }}
              >
                <div className="text-[10.5px]" style={{ color: 'var(--sci-muted)' }}>
                  Y Mean ± SD
                </div>
                <div className="sci-mono mt-1 font-semibold" style={{ color: 'var(--sci-fg)' }}>
                  {analysis.yStats
                    ? `${formatStatNumber(analysis.yStats.mean, 2)} ± ${formatStatNumber(analysis.yStats.sd, 2)}`
                    : '—'}
                </div>
              </div>

              <div
                className="rounded-lg p-2.5"
                style={{ backgroundColor: 'var(--sci-table-even)' }}
              >
                <div className="text-[10.5px]" style={{ color: 'var(--sci-muted)' }}>
                  Pearson r / R²
                </div>
                <div className="sci-mono mt-1 font-semibold" style={{ color: 'var(--sci-accent)' }}>
                  {analysis.regression
                    ? `${formatStatNumber(analysis.regression.r, 3)} / ${formatStatNumber(analysis.regression.rSquared, 3)}`
                    : '—'}
                </div>
              </div>

              <div
                className="col-span-2 rounded-lg p-2.5"
                style={{ backgroundColor: 'var(--sci-table-even)' }}
              >
                <div className="text-[10.5px]" style={{ color: 'var(--sci-muted)' }}>
                  Welch Two-Sample t-Test
                </div>
                <div className="sci-mono mt-1 font-semibold" style={{ color: 'var(--sci-fg)' }}>
                  {analysis.welchTTest
                    ? `t(${analysis.welchTTest.df.toFixed(1)}) = ${formatStatNumber(analysis.welchTTest.tStat, 2)}, p = ${formatPValue(analysis.welchTTest.pValue)}`
                    : 'Requires 2 categorical groups'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenDataStudio}
              className="sci-btn-secondary flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
            >
              Open Data &amp; Statistics Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="sci-card rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <BookOpen className="h-4 w-4" style={{ color: 'var(--sci-accent)' }} />
                <h3 className="text-sm font-semibold" style={{ color: 'var(--sci-fg)' }}>
                  Linked References
                </h3>
              </div>
              <span className="sci-mono text-[11px]" style={{ color: 'var(--sci-muted)' }}>
                {activeExperiment.citationIds.length} linked
              </span>
            </div>

            <div className="space-y-2">
              {citations.map((cit) => {
                const linked = activeExperiment.citationIds.includes(cit.id);
                return (
                  <button
                    key={cit.id}
                    type="button"
                    onClick={() => handleToggleCitation(cit.id)}
                    className="w-full rounded-lg border p-2.5 text-left text-xs transition-colors"
                    style={{
                      backgroundColor: linked
                        ? 'var(--sci-accent-soft)'
                        : 'var(--sci-table-even)',
                      borderColor: linked ? 'var(--sci-accent)' : 'var(--sci-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="sci-mono text-[10.5px] font-semibold" style={{ color: 'var(--sci-accent)' }}>
                        @{cit.bibtexKey}
                      </span>
                      <span className="sci-mono text-[10px]" style={{ color: 'var(--sci-muted)' }}>
                        {cit.year}
                      </span>
                    </div>
                    <div className="mt-1 line-clamp-2 font-medium" style={{ color: 'var(--sci-fg)' }}>
                      {cit.title}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
