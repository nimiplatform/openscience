import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { exportDatasetToCsv, parseCsvToDataset } from '@/science/csv';
import {
  analyzeExperimentDataset,
  formatPValue,
  formatStatNumber,
} from '@/science/stats';
import type { DataColumn, Experiment, ExperimentDataset } from '@/science/types';
import { ScientificPlotter } from './ScientificPlotter';

interface DataStudioViewProps {
  readonly experiment: Experiment;
  readonly onUpdateDataset: (dataset: ExperimentDataset) => void;
}

export function DataStudioView({
  experiment,
  onUpdateDataset,
}: DataStudioViewProps) {
  const { dataset } = experiment;
  const analysis = analyzeExperimentDataset(dataset);

  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvError, setCsvError] = useState<string | null>(null);
  const [newColLabel, setNewColLabel] = useState('');
  const [newColUnit, setNewColUnit] = useState('');
  const [newColKind, setNewColKind] = useState<'numeric' | 'category'>('numeric');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const numericCols = dataset.columns.filter((c) => c.kind === 'numeric');
  const categoryCols = dataset.columns.filter((c) => c.kind === 'category');

  const handleCellChange = (rowId: string, col: DataColumn, rawValue: string) => {
    const nextRows = dataset.rows.map((row) => {
      if (row.id !== rowId) return row;
      let parsedVal: number | string = rawValue;
      if (col.kind === 'numeric') {
        const trimmed = rawValue.trim();
        if (trimmed === '' || trimmed === '-' || trimmed === '.') {
          parsedVal = trimmed;
        } else {
          const num = Number(trimmed);
          parsedVal = Number.isFinite(num) ? num : rawValue;
        }
      }
      return {
        ...row,
        values: {
          ...row.values,
          [col.key]: parsedVal,
        },
      };
    });
    onUpdateDataset({ ...dataset, rows: nextRows });
  };

  const handleAddRow = () => {
    const lastRow = dataset.rows[dataset.rows.length - 1];
    const values: Record<string, number | string> = {};
    for (const col of dataset.columns) {
      if (col.kind === 'category') {
        values[col.key] = lastRow ? String(lastRow.values[col.key] ?? 'Control') : 'Control';
      } else {
        values[col.key] = 0;
      }
    }
    onUpdateDataset({
      ...dataset,
      rows: [...dataset.rows, { id: `row-${Date.now()}`, values }],
    });
  };

  const handleDeleteRow = (rowId: string) => {
    onUpdateDataset({
      ...dataset,
      rows: dataset.rows.filter((r) => r.id !== rowId),
    });
  };

  const handleAddColumn = () => {
    const label = newColLabel.trim();
    if (!label) return;
    const baseKey =
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || `col_${dataset.columns.length + 1}`;
    let key = baseKey;
    let n = 2;
    while (dataset.columns.some((c) => c.key === key)) {
      key = `${baseKey}_${n}`;
      n += 1;
    }
    const newCol: DataColumn = {
      key,
      label,
      unit: newColUnit.trim() || undefined,
      kind: newColKind,
    };
    onUpdateDataset({
      ...dataset,
      columns: [...dataset.columns, newCol],
      rows: dataset.rows.map((r) => ({
        ...r,
        values: { ...r.values, [key]: newColKind === 'numeric' ? 0 : 'Control' },
      })),
    });
    setNewColLabel('');
    setNewColUnit('');
  };

  const handleExportCsv = () => {
    const csv = exportDatasetToCsv(dataset);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${experiment.code.toLowerCase()}-dataset.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyCsvImport = () => {
    try {
      const parsed = parseCsvToDataset(csvText);
      onUpdateDataset(parsed);
      setCsvError(null);
      setCsvText('');
      setShowCsvImport(false);
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Failed to parse CSV.');
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      try {
        const parsed = parseCsvToDataset(content);
        onUpdateDataset(parsed);
        setCsvError(null);
        setShowCsvImport(false);
      } catch (err) {
        setCsvError(err instanceof Error ? err.message : 'Failed to parse CSV file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Headline Statistical KPI Ribbon */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="sci-card rounded-xl p-4">
          <div className="text-[11px] font-medium" style={{ color: 'var(--sci-muted)' }}>
            Y Mean ± Sample SD
          </div>
          <div className="sci-mono mt-1.5 text-lg font-bold" style={{ color: 'var(--sci-fg)' }}>
            {analysis.yStats
              ? `${formatStatNumber(analysis.yStats.mean, 2)} ± ${formatStatNumber(analysis.yStats.sd, 2)}`
              : '—'}
          </div>
          <div className="sci-mono mt-1 text-[11px]" style={{ color: 'var(--sci-muted)' }}>
            n = {analysis.yStats?.n ?? 0} · Median {formatStatNumber(analysis.yStats?.median, 2)} · SEM{' '}
            {formatStatNumber(analysis.yStats?.sem, 2)}
          </div>
        </div>

        <div className="sci-card rounded-xl p-4">
          <div className="text-[11px] font-medium" style={{ color: 'var(--sci-muted)' }}>
            Pearson Correlation (r) &amp; R²
          </div>
          <div className="sci-mono mt-1.5 text-lg font-bold" style={{ color: 'var(--sci-accent)' }}>
            {analysis.regression
              ? `r = ${formatStatNumber(analysis.regression.r, 3)}`
              : '—'}
          </div>
          <div className="sci-mono mt-1 text-[11px]" style={{ color: 'var(--sci-muted)' }}>
            R² = {formatStatNumber(analysis.regression?.rSquared, 3)} (n ={' '}
            {analysis.regression?.n ?? 0} pairs)
          </div>
        </div>

        <div className="sci-card rounded-xl p-4">
          <div className="text-[11px] font-medium" style={{ color: 'var(--sci-muted)' }}>
            OLS Linear Regression
          </div>
          <div className="sci-mono mt-1.5 text-lg font-bold" style={{ color: 'var(--sci-fg)' }}>
            {analysis.regression
              ? `β₁ = ${formatStatNumber(analysis.regression.slope, 3)}`
              : '—'}
          </div>
          <div className="sci-mono mt-1 text-[11px]" style={{ color: 'var(--sci-muted)' }}>
            Intercept {formatStatNumber(analysis.regression?.intercept, 2)} · SE(β₁){' '}
            {formatStatNumber(analysis.regression?.stdErrorSlope, 3)}
          </div>
        </div>

        <div className="sci-card rounded-xl p-4">
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium">
            <span style={{ color: 'var(--sci-muted)' }}>Welch Two-Sample t-Test</span>
            {analysis.welchTTest && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  analysis.welchTTest.significant05 ? 'sci-pill-emerald' : 'sci-pill-amber'
                }`}
              >
                {analysis.welchTTest.significant05 ? 'p < 0.05' : 'n.s.'}
              </span>
            )}
          </div>
          <div className="sci-mono mt-1.5 text-lg font-bold" style={{ color: 'var(--sci-fg)' }}>
            {analysis.welchTTest
              ? `t = ${formatStatNumber(analysis.welchTTest.tStat, 2)}`
              : '—'}
          </div>
          <div className="sci-mono mt-1 text-[11px]" style={{ color: 'var(--sci-muted)' }}>
            {analysis.welchTTest
              ? `df = ${analysis.welchTTest.df.toFixed(1)} · p = ${formatPValue(analysis.welchTTest.pValue)} · d = ${formatStatNumber(analysis.welchTTest.cohensD, 2)}`
              : 'Select a categorical group column'}
          </div>
        </div>
      </div>

      {/* Column Role Mapping Bar */}
      <div className="sci-card flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2">
            <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
              X Axis:
            </span>
            <select
              aria-label="Select X numeric column"
              value={dataset.xColumn}
              onChange={(e) => onUpdateDataset({ ...dataset, xColumn: e.target.value })}
              className="sci-input rounded-md px-2 py-1 text-xs"
            >
              {numericCols.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                  {c.unit ? ` (${c.unit})` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
              Y Outcome:
            </span>
            <select
              aria-label="Select Y numeric column"
              value={dataset.yColumn}
              onChange={(e) => onUpdateDataset({ ...dataset, yColumn: e.target.value })}
              className="sci-input rounded-md px-2 py-1 text-xs"
            >
              {numericCols.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                  {c.unit ? ` (${c.unit})` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2">
            <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
              Group Cohort:
            </span>
            <select
              aria-label="Select grouping column"
              value={dataset.groupColumn ?? ''}
              onChange={(e) =>
                onUpdateDataset({
                  ...dataset,
                  groupColumn: e.target.value || undefined,
                })
              }
              className="sci-input rounded-md px-2 py-1 text-xs"
            >
              <option value="">None (Ungrouped)</option>
              {categoryCols.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCsvImport((v) => !v)}
            className="sci-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium"
          >
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="sci-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* CSV Import Panel */}
      {showCsvImport && (
        <div className="sci-card space-y-3 rounded-xl p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-semibold" style={{ color: 'var(--sci-fg)' }}>
                Import CSV Dataset
              </h4>
              <p className="text-[11px]" style={{ color: 'var(--sci-muted)' }}>
                Paste RFC-4180 CSV with header row (units in parentheses, e.g.{' '}
                <code>Dose (mM),Response (umol/min),Group</code>) or upload a <code>.csv</code> file.
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="sci-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
              >
                <Upload className="h-3.5 w-3.5" />
                Choose .csv File
              </button>
            </div>
          </div>

          {csvError && (
            <div className="sci-pill-rose flex items-center gap-2 rounded-lg px-3 py-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{csvError}</span>
            </div>
          )}

          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={'Dose (mM),Response (umol/min),Group\n1.0,18.4,Control\n5.0,49.2,Control\n1.0,9.7,Treatment\n5.0,31.1,Treatment'}
            className="sci-input sci-mono w-full rounded-lg p-3 text-xs"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowCsvImport(false);
                setCsvError(null);
              }}
              className="sci-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyCsvImport}
              className="sci-btn-primary rounded-lg px-4 py-1.5 text-xs font-semibold"
            >
              Load CSV into Active Experiment
            </button>
          </div>
        </div>
      )}

      {/* Plotter + Statistical Breakdown Grid */}
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <ScientificPlotter analysis={analysis} experimentCode={experiment.code} />
        </div>

        <div className="space-y-4 xl:col-span-5">
          {/* Descriptive Statistics Table */}
          <div className="sci-card rounded-xl p-4 text-xs">
            <h3 className="mb-2.5 text-sm font-semibold" style={{ color: 'var(--sci-fg)' }}>
              Descriptive Summary
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr
                    className="border-b text-[10.5px] uppercase tracking-wider"
                    style={{ borderColor: 'var(--sci-border)', color: 'var(--sci-muted)' }}
                  >
                    <th className="py-1.5 text-left font-semibold">Metric</th>
                    <th className="py-1.5 text-right font-semibold">
                      {analysis.xColumn?.label ?? 'X'}
                    </th>
                    <th className="py-1.5 text-right font-semibold">
                      {analysis.yColumn?.label ?? 'Y'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--sci-border)' }}>
                  {(
                    [
                      ['Count (n)', analysis.xStats?.n, analysis.yStats?.n, 0],
                      ['Mean', analysis.xStats?.mean, analysis.yStats?.mean, 3],
                      ['Median', analysis.xStats?.median, analysis.yStats?.median, 3],
                      ['Sample SD', analysis.xStats?.sd, analysis.yStats?.sd, 3],
                      ['SEM', analysis.xStats?.sem, analysis.yStats?.sem, 3],
                      ['Q1 / Q3', null, null, 2],
                      ['Min / Max', null, null, 2],
                    ] as const
                  ).map(([label, xVal, yVal, digits]) => {
                    if (label === 'Q1 / Q3') {
                      return (
                        <tr key={label}>
                          <td className="py-1.5" style={{ color: 'var(--sci-muted)' }}>
                            IQR (Q1 – Q3)
                          </td>
                          <td className="sci-num py-1.5">
                            {analysis.xStats
                              ? `${formatStatNumber(analysis.xStats.q1, 2)} – ${formatStatNumber(analysis.xStats.q3, 2)}`
                              : '—'}
                          </td>
                          <td className="sci-num py-1.5">
                            {analysis.yStats
                              ? `${formatStatNumber(analysis.yStats.q1, 2)} – ${formatStatNumber(analysis.yStats.q3, 2)}`
                              : '—'}
                          </td>
                        </tr>
                      );
                    }
                    if (label === 'Min / Max') {
                      return (
                        <tr key={label}>
                          <td className="py-1.5" style={{ color: 'var(--sci-muted)' }}>
                            Range (Min – Max)
                          </td>
                          <td className="sci-num py-1.5">
                            {analysis.xStats
                              ? `${formatStatNumber(analysis.xStats.min, 2)} – ${formatStatNumber(analysis.xStats.max, 2)}`
                              : '—'}
                          </td>
                          <td className="sci-num py-1.5">
                            {analysis.yStats
                              ? `${formatStatNumber(analysis.yStats.min, 2)} – ${formatStatNumber(analysis.yStats.max, 2)}`
                              : '—'}
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr key={label}>
                        <td className="py-1.5" style={{ color: 'var(--sci-muted)' }}>
                          {label}
                        </td>
                        <td className="sci-num py-1.5">
                          {digits === 0
                            ? xVal ?? '—'
                            : formatStatNumber(xVal as number | undefined, digits)}
                        </td>
                        <td className="sci-num py-1.5">
                          {digits === 0
                            ? yVal ?? '—'
                            : formatStatNumber(yVal as number | undefined, digits)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cohort Comparison & Welch's t-Test */}
          <div className="sci-card rounded-xl p-4 text-xs space-y-2.5">
            <h3 className="text-sm font-semibold" style={{ color: 'var(--sci-fg)' }}>
              Cohort Breakdown &amp; Welch&apos;s t-Test
            </h3>
            {analysis.groups.length > 0 ? (
              <div className="space-y-1.5">
                {analysis.groups.map((g) => (
                  <div
                    key={g.group}
                    className="flex items-center justify-between gap-2 rounded-lg px-3 py-2"
                    style={{ backgroundColor: 'var(--sci-table-even)' }}
                  >
                    <div>
                      <span className="font-semibold" style={{ color: 'var(--sci-fg)' }}>
                        {g.group}
                      </span>
                      <span className="sci-mono ml-2 text-[11px]" style={{ color: 'var(--sci-muted)' }}>
                        (n = {g.stats.n})
                      </span>
                    </div>
                    <div className="sci-mono text-[11.5px]" style={{ color: 'var(--sci-fg)' }}>
                      {formatStatNumber(g.stats.mean, 2)} ± {formatStatNumber(g.stats.sd, 2)} SD
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: 'var(--sci-muted)' }}>No numeric group values yet.</p>
            )}

            {analysis.welchTTest && (
              <div
                className="rounded-lg border p-3 sci-mono text-[11px] space-y-1"
                style={{
                  backgroundColor: 'var(--sci-accent-soft)',
                  borderColor: 'var(--sci-accent)',
                  color: 'var(--sci-fg)',
                }}
              >
                <div className="font-sans text-[11px] font-semibold">
                  {analysis.welchTTest.groupA} vs {analysis.welchTTest.groupB}
                </div>
                <div>
                  ΔMean = {formatStatNumber(analysis.welchTTest.meanDiff, 3)} | t ={' '}
                  {formatStatNumber(analysis.welchTTest.tStat, 3)} | df ={' '}
                  {analysis.welchTTest.df.toFixed(2)}
                </div>
                <div>
                  Two-tailed p = {formatPValue(analysis.welchTTest.pValue)} | Cohen&apos;s d ={' '}
                  {formatStatNumber(analysis.welchTTest.cohensD, 3)}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Editable Numeric Dataset Table */}
      <div className="sci-card rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--sci-fg)' }}>
              Editable Experimental Dataset ({dataset.rows.length} rows)
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--sci-muted)' }}>
              Edit any measurement cell directly—statistics and SVG plots recalculate on every keystroke.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddRow}
            className="sci-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Row
          </button>
        </div>

        <div className="overflow-x-auto rounded-lg border" style={{ borderColor: 'var(--sci-border)' }}>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr
                className="border-b text-[11px]"
                style={{
                  backgroundColor: 'var(--sci-subtle)',
                  borderColor: 'var(--sci-border)',
                  color: 'var(--sci-muted)',
                }}
              >
                <th className="w-10 px-2.5 py-2 text-left font-semibold">#</th>
                {dataset.columns.map((col) => (
                  <th key={col.key} className="px-2.5 py-2 text-left font-semibold">
                    <span>{col.label}</span>
                    {col.unit && (
                      <span className="sci-mono ml-1 text-[10px] opacity-80">({col.unit})</span>
                    )}
                    <span className="ml-1.5 rounded px-1 py-0.5 text-[9.5px] uppercase opacity-70">
                      {col.kind === 'numeric' ? 'num' : 'cat'}
                    </span>
                  </th>
                ))}
                <th className="w-10 px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {dataset.rows.map((row, idx) => (
                <tr
                  key={row.id}
                  className="sci-data-row border-b"
                  style={{ borderColor: 'var(--sci-border)' }}
                >
                  <td className="sci-mono px-2.5 py-1.5 text-[11px]" style={{ color: 'var(--sci-dim)' }}>
                    {idx + 1}
                  </td>
                  {dataset.columns.map((col) => (
                    <td key={col.key} className="px-2 py-1">
                      <input
                        type="text"
                        aria-label={`Row ${idx + 1} ${col.label}`}
                        value={row.values[col.key] ?? ''}
                        onChange={(e) => handleCellChange(row.id, col, e.target.value)}
                        className={`sci-input w-full min-w-20 rounded px-2 py-1 text-xs ${
                          col.kind === 'numeric' ? 'sci-mono text-right' : ''
                        }`}
                      />
                    </td>
                  ))}
                  <td className="px-2 py-1 text-center">
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(row.id)}
                      aria-label={`Delete row ${idx + 1}`}
                      className="rounded p-1 opacity-60 hover:text-rose-600 hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Column Utility Bar */}
        <div
          className="flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs"
          style={{
            backgroundColor: 'var(--sci-table-even)',
            borderColor: 'var(--sci-border)',
          }}
        >
          <span className="font-medium" style={{ color: 'var(--sci-muted)' }}>
            Add Column:
          </span>
          <input
            type="text"
            value={newColLabel}
            onChange={(e) => setNewColLabel(e.target.value)}
            placeholder="Column label (e.g. Absorbance)"
            className="sci-input w-44 rounded px-2.5 py-1 text-xs"
          />
          <input
            type="text"
            value={newColUnit}
            onChange={(e) => setNewColUnit(e.target.value)}
            placeholder="Unit (optional)"
            className="sci-input w-28 rounded px-2.5 py-1 text-xs"
          />
          <select
            aria-label="New column type"
            value={newColKind}
            onChange={(e) => setNewColKind(e.target.value as 'numeric' | 'category')}
            className="sci-input rounded px-2 py-1 text-xs"
          >
            <option value="numeric">Numeric</option>
            <option value="category">Category</option>
          </select>
          <button
            type="button"
            onClick={handleAddColumn}
            className="sci-btn-secondary inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        </div>
      </div>
    </div>
  );
}
