import { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { AiLabScientistDrawer } from '@/components/AiLabScientistDrawer';
import { DataStudioView } from '@/components/DataStudioView';
import { ExperimentsView } from '@/components/ExperimentsView';
import { LiteratureView } from '@/components/LiteratureView';
import { Sidebar, type WorkbenchView } from '@/components/Sidebar';
import { attachPassiveNimiLifecycle } from '@/lib/nimi-adapter';
import { attachOpenScienceIntegrationProvider } from '@/lib/nimi-integrations';
import { buildExperimentFromDraft, type ExperimentDraft } from '@/lib/nimi-scientist';
import {
  createDefaultWorkbenchState,
  loadWorkbenchState,
  nextExperimentCode,
  saveWorkbenchState,
} from '@/science/seed';
import type {
  Citation,
  Experiment,
  ExperimentDataset,
  WorkbenchState,
} from '@/science/types';

const VIEW_TITLES: Record<WorkbenchView, { title: string; subtitle: string }> = {
  experiments: {
    title: 'Experiments & Hypotheses Registry',
    subtitle: 'Design falsifiable studies, track protocols, and log observations locally',
  },
  data: {
    title: 'Data Table & Statistical Analysis Studio',
    subtitle: 'Interactive numeric datasets, exact statistical tests, and live SVG plotting',
  },
  literature: {
    title: 'Literature & BibTeX Reference Library',
    subtitle: 'Curate papers, link citations to studies, and import/export authentic .bib files',
  },
};

export function App() {
  const [state, setState] = useState<WorkbenchState>(() => loadWorkbenchState());
  const [activeView, setActiveView] = useState<WorkbenchView>('experiments');
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;

  const abortInFlightRef = useRef<(() => void) | null>(null);

  const registerAbortHandler = useCallback((fn: (() => void) | null) => {
    abortInFlightRef.current = fn;
  }, []);

  // Persist workbench locally on every update
  useEffect(() => {
    saveWorkbenchState(state);
  }, [state]);

  // Passive Nimi lifecycle: abort in-flight AI turns on scope loss, NEVER wipe local lab data on transient disconnect
  useEffect(() => {
    return attachPassiveNimiLifecycle({
      onAbortInFlightWork: () => {
        abortInFlightRef.current?.();
      },
    });
  }, []);

  // Passive cross-app integration provider (`io.github.nimiplatform.openscience.experiments.v1`)
  useEffect(() => {
    return attachOpenScienceIntegrationProvider({
      readState: () => stateRef.current,
    });
  }, []);

  const activeExperiment =
    state.experiments.find((e) => e.id === state.activeExperimentId) ??
    state.experiments[0];

  const handleSelectExperiment = (id: string) => {
    setState((prev) => ({ ...prev, activeExperimentId: id }));
  };

  const handleUpdateExperiment = (updated: Experiment) => {
    setState((prev) => ({
      ...prev,
      experiments: prev.experiments.map((exp) =>
        exp.id === updated.id ? updated : exp,
      ),
    }));
  };

  const handleUpdateDataset = (dataset: ExperimentDataset) => {
    handleUpdateExperiment({
      ...activeExperiment,
      dataset,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleCreateManualExperiment = (input: {
    title: string;
    domain: string;
    hypothesis: string;
    independentVar: string;
    dependentVar: string;
    controlCondition: string;
  }) => {
    const today = new Date().toISOString().slice(0, 10);
    const stamp = Date.now();
    const newExp: Experiment = {
      id: `exp-${stamp}`,
      code: nextExperimentCode(state.experiments),
      domain: input.domain,
      title: input.title,
      hypothesis: input.hypothesis,
      independentVar: input.independentVar,
      dependentVar: input.dependentVar,
      controlCondition: input.controlCondition,
      status: 'Planned',
      protocol: [
        { id: `step-${stamp}-1`, text: 'Prepare control and treatment cohorts according to baseline specs.', done: false },
        { id: `step-${stamp}-2`, text: 'Record replicate numeric observations across planned levels.', done: false },
        { id: `step-${stamp}-3`, text: 'Evaluate OLS regression and Welch two-sample t-test in Data Studio.', done: false },
      ],
      observations: '',
      findings: '',
      dataset: {
        columns: [
          { key: 'dose_x', label: input.independentVar.slice(0, 24) || 'X Value', kind: 'numeric' },
          { key: 'response_y', label: input.dependentVar.slice(0, 24) || 'Y Outcome', kind: 'numeric' },
          { key: 'condition', label: 'Condition', kind: 'category' },
        ],
        xColumn: 'dose_x',
        yColumn: 'response_y',
        groupColumn: 'condition',
        rows: [
          { id: `r-${stamp}-1`, values: { dose_x: 1, response_y: 10.2, condition: 'Control' } },
          { id: `r-${stamp}-2`, values: { dose_x: 2, response_y: 15.6, condition: 'Control' } },
          { id: `r-${stamp}-3`, values: { dose_x: 1, response_y: 13.8, condition: 'Treatment' } },
          { id: `r-${stamp}-4`, values: { dose_x: 2, response_y: 21.4, condition: 'Treatment' } },
        ],
      },
      citationIds: [],
      createdAt: today,
      updatedAt: today,
    };

    setState((prev) => ({
      ...prev,
      experiments: [newExp, ...prev.experiments],
      activeExperimentId: newExp.id,
    }));
  };

  const handleCreateFromAiDraft = (draft: ExperimentDraft) => {
    setState((prev) => {
      const created = buildExperimentFromDraft(draft, nextExperimentCode(prev.experiments));
      return {
        ...prev,
        experiments: [created, ...prev.experiments],
        activeExperimentId: created.id,
      };
    });
    setActiveView('experiments');
  };

  const handleDeleteExperiment = (id: string) => {
    setState((prev) => {
      if (prev.experiments.length <= 1) return prev;
      const remaining = prev.experiments.filter((e) => e.id !== id);
      return {
        ...prev,
        experiments: remaining,
        activeExperimentId:
          prev.activeExperimentId === id ? remaining[0].id : prev.activeExperimentId,
      };
    });
  };

  const handleAddCitations = (incoming: readonly Citation[]) => {
    setState((prev) => {
      const existingKeys = new Set(prev.citations.map((c) => c.bibtexKey.toLowerCase()));
      const deduped = incoming.filter((c) => !existingKeys.has(c.bibtexKey.toLowerCase()));
      const additions = deduped.length > 0 ? deduped : incoming;
      return {
        ...prev,
        citations: [...additions, ...prev.citations],
      };
    });
  };

  const handleUpdateCitation = (updated: Citation) => {
    setState((prev) => ({
      ...prev,
      citations: prev.citations.map((c) => (c.id === updated.id ? updated : c)),
    }));
  };

  const handleDeleteCitation = (id: string) => {
    setState((prev) => ({
      ...prev,
      citations: prev.citations.filter((c) => c.id !== id),
      experiments: prev.experiments.map((exp) => ({
        ...exp,
        citationIds: exp.citationIds.filter((cid) => cid !== id),
      })),
    }));
  };

  const handleToggleCitationLink = (citationId: string) => {
    const has = activeExperiment.citationIds.includes(citationId);
    handleUpdateExperiment({
      ...activeExperiment,
      citationIds: has
        ? activeExperiment.citationIds.filter((id) => id !== citationId)
        : [...activeExperiment.citationIds, citationId],
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleApplyFindingsParagraph = (paragraph: string) => {
    handleUpdateExperiment({
      ...activeExperiment,
      findings: paragraph,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleResetStarter = () => {
    const fresh = createDefaultWorkbenchState();
    setState(fresh);
  };

  const headerMeta = VIEW_TITLES[activeView];

  return (
    <div
      className="flex h-full min-h-screen w-full overflow-hidden"
      style={{ backgroundColor: 'var(--sci-bg)', color: 'var(--sci-fg)' }}
    >
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        experiments={state.experiments}
        activeExperimentId={activeExperiment.id}
        onSelectExperiment={handleSelectExperiment}
        citationCount={state.citations.length}
        onResetStarter={handleResetStarter}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Clean Product Top Bar — zero permanent Nimi status bars or model pills */}
        <header
          className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-3.5"
          style={{
            backgroundColor: 'var(--sci-surface)',
            borderColor: 'var(--sci-border)',
          }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-bold tracking-tight" style={{ color: 'var(--sci-fg)' }}>
                {headerMeta.title}
              </h1>
              <span className="sci-mono sci-pill-teal rounded-md px-2 py-0.5 text-[11px] font-semibold">
                {activeExperiment.code}
              </span>
            </div>
            <p className="truncate text-xs" style={{ color: 'var(--sci-muted)' }}>
              {headerMeta.subtitle}
            </p>
          </div>

          <button
            type="button"
            data-testid="sci-open-ai-btn"
            onClick={() => setAiDrawerOpen(true)}
            className="sci-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold shadow-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Lab Scientist
          </button>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 overflow-y-auto px-6 py-5">
          {activeView === 'experiments' && (
            <ExperimentsView
              experiments={state.experiments}
              activeExperiment={activeExperiment}
              citations={state.citations}
              onSelectExperiment={handleSelectExperiment}
              onUpdateExperiment={handleUpdateExperiment}
              onCreateExperiment={handleCreateManualExperiment}
              onDeleteExperiment={handleDeleteExperiment}
              onOpenDataStudio={() => setActiveView('data')}
            />
          )}

          {activeView === 'data' && (
            <DataStudioView
              experiment={activeExperiment}
              onUpdateDataset={handleUpdateDataset}
            />
          )}

          {activeView === 'literature' && (
            <LiteratureView
              citations={state.citations}
              activeExperiment={activeExperiment}
              onAddCitations={handleAddCitations}
              onUpdateCitation={handleUpdateCitation}
              onDeleteCitation={handleDeleteCitation}
              onToggleCitationLink={handleToggleCitationLink}
            />
          )}
        </main>
      </div>

      {/* On-demand AI Lab Scientist & Protocol Designer Drawer */}
      <AiLabScientistDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        activeExperiment={activeExperiment}
        registerAbortHandler={registerAbortHandler}
        onCreateFromDraft={handleCreateFromAiDraft}
        onApplyFindingsParagraph={handleApplyFindingsParagraph}
      />
    </div>
  );
}
