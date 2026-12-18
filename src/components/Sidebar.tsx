import {
  BarChart3,
  BookOpen,
  FlaskConical,
  RotateCcw,
} from 'lucide-react';
import type { Experiment, ExperimentStatus } from '@/science/types';
import { OpenScienceMark } from './OpenScienceMark';

export type WorkbenchView = 'experiments' | 'data' | 'literature';

interface SidebarProps {
  readonly activeView: WorkbenchView;
  readonly onSelectView: (view: WorkbenchView) => void;
  readonly experiments: readonly Experiment[];
  readonly activeExperimentId: string;
  readonly onSelectExperiment: (id: string) => void;
  readonly citationCount: number;
  readonly onResetStarter: () => void;
}

const STATUS_DOT: Record<ExperimentStatus, string> = {
  Planned: '#94a3b8',
  Running: '#f59e0b',
  Analyzed: '#14b8a6',
  Published: '#34d399',
};

export function Sidebar({
  activeView,
  onSelectView,
  experiments,
  activeExperimentId,
  onSelectExperiment,
  citationCount,
  onResetStarter,
}: SidebarProps) {
  const navItems: readonly {
    readonly id: WorkbenchView;
    readonly testId: string;
    readonly label: string;
    readonly icon: typeof FlaskConical;
    readonly badge?: number;
    readonly badgeTestId?: string;
  }[] = [
    {
      id: 'experiments',
      testId: 'sci-nav-experiments',
      label: 'Experiments',
      icon: FlaskConical,
      badge: experiments.length,
      badgeTestId: 'sci-exp-count',
    },
    {
      id: 'data',
      testId: 'sci-nav-data',
      label: 'Data & Statistics',
      icon: BarChart3,
    },
    {
      id: 'literature',
      testId: 'sci-nav-literature',
      label: 'Literature & BibTeX',
      icon: BookOpen,
      badge: citationCount,
    },
  ];

  return (
    <aside
      className="flex w-64 shrink-0 flex-col border-r select-none"
      style={{
        backgroundColor: 'var(--sci-sidebar-bg)',
        borderColor: 'var(--sci-sidebar-border)',
        color: 'var(--sci-sidebar-fg)',
      }}
    >
      {/* Brand Header */}
      <div
        className="flex items-center gap-2.5 border-b px-4 py-4"
        style={{
          backgroundColor: 'var(--sci-sidebar-bg-deep)',
          borderColor: 'var(--sci-sidebar-border)',
        }}
      >
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/15 text-teal-400">
          <OpenScienceMark className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold tracking-tight">OpenScience</div>
          <div
            className="truncate text-[10.5px] font-medium"
            style={{ color: 'var(--sci-sidebar-muted)' }}
          >
            Research Workbench
          </div>
        </div>
      </div>

      {/* Primary Workspace Navigation */}
      <nav aria-label="Workbench sections" className="space-y-1 px-2.5 py-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={item.testId}
              onClick={() => onSelectView(item.id)}
              className="flex w-full items-center justify-between gap-2 rounded-lg border-l-2 px-3 py-2 text-left text-xs font-medium transition-colors"
              style={{
                backgroundColor: active ? 'var(--sci-sidebar-active-bg)' : 'transparent',
                borderLeftColor: active ? 'var(--sci-sidebar-active-border)' : 'transparent',
                color: active ? '#ffffff' : 'var(--sci-sidebar-fg)',
              }}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0 text-teal-400" />
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  data-testid={item.badgeTestId}
                  className="sci-mono rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                  style={{
                    backgroundColor: active
                      ? 'rgba(20, 184, 166, 0.25)'
                      : 'rgba(255, 255, 255, 0.08)',
                    color: active ? '#5eead4' : 'var(--sci-sidebar-muted)',
                  }}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Research Projects Quick Switcher */}
      <div
        className="flex-1 overflow-y-auto border-t px-2.5 py-3"
        style={{ borderColor: 'var(--sci-sidebar-border)' }}
      >
        <div
          className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--sci-sidebar-muted)' }}
        >
          Research Projects
        </div>
        <div className="space-y-1">
          {experiments.map((exp) => {
            const isSelected = exp.id === activeExperimentId;
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() => onSelectExperiment(exp.id)}
                className="w-full rounded-lg px-2.5 py-2 text-left transition-colors"
                style={{
                  backgroundColor: isSelected
                    ? 'rgba(20, 184, 166, 0.14)'
                    : 'transparent',
                  border: isSelected
                    ? '1px solid rgba(20, 184, 166, 0.35)'
                    : '1px solid transparent',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="sci-mono text-[10px] font-semibold text-teal-300">
                    {exp.code}
                  </span>
                  <span className="flex items-center gap-1 text-[10px]" style={{ color: 'var(--sci-sidebar-muted)' }}>
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: STATUS_DOT[exp.status] }}
                    />
                    {exp.status}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-xs font-medium text-slate-100">
                  {exp.title}
                </div>
                <div
                  className="mt-0.5 truncate text-[10px]"
                  style={{ color: 'var(--sci-sidebar-muted)' }}
                >
                  {exp.domain} · {exp.dataset.rows.length} rows
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer Utilities */}
      <div
        className="flex items-center justify-between gap-2 border-t px-3.5 py-2.5 text-[10.5px]"
        style={{
          backgroundColor: 'var(--sci-sidebar-bg-deep)',
          borderColor: 'var(--sci-sidebar-border)',
          color: 'var(--sci-sidebar-muted)',
        }}
      >
        <span>Local-first lab store</span>
        <button
          type="button"
          onClick={onResetStarter}
          title="Restore starter research projects and citations"
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>
    </aside>
  );
}
