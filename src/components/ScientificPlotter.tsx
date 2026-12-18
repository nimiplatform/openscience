import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { formatPValue, formatStatNumber } from '@/science/stats';
import type { DatasetAnalysis } from '@/science/types';

export type PlotMode = 'scatter' | 'bar' | 'histogram';
export type ErrorBarKind = 'sem' | 'sd';

interface ScientificPlotterProps {
  readonly analysis: DatasetAnalysis;
  readonly experimentCode: string;
}

const GROUP_COLORS = [
  '#0f766e', // teal
  '#d97706', // amber
  '#4f46e5', // indigo
  '#be123c', // rose
  '#0284c7', // sky
  '#7c3aed', // violet
];

function computeTicks(minVal: number, maxVal: number, count: number = 5): number[] {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
  if (minVal === maxVal) {
    return [minVal - 1, minVal, minVal + 1];
  }
  const step = (maxVal - minVal) / (count - 1);
  return Array.from({ length: count }, (_, i) => minVal + i * step);
}

function formatAxisTick(v: number): string {
  if (Math.abs(v) >= 1000) return v.toFixed(0);
  if (Math.abs(v) >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

export function ScientificPlotter({
  analysis,
  experimentCode,
}: ScientificPlotterProps) {
  const [plotMode, setPlotMode] = useState<PlotMode>('scatter');
  const [errorBarKind, setErrorBarKind] = useState<ErrorBarKind>('sem');
  const [hoveredPointId, setHoveredPointId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const width = 620;
  const height = 320;
  const pad = { top: 34, right: 26, bottom: 48, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xLabel = analysis.xColumn
    ? analysis.xColumn.unit
      ? `${analysis.xColumn.label} (${analysis.xColumn.unit})`
      : analysis.xColumn.label
    : 'Independent Variable (X)';
  const yLabel = analysis.yColumn
    ? analysis.yColumn.unit
      ? `${analysis.yColumn.label} (${analysis.yColumn.unit})`
      : analysis.yColumn.label
    : 'Dependent Variable (Y)';

  const uniqueGroups = Array.from(new Set(analysis.points.map((p) => p.group)));
  const groupColorMap = new Map<string, string>();
  uniqueGroups.forEach((g, idx) => {
    groupColorMap.set(g, GROUP_COLORS[idx % GROUP_COLORS.length]);
  });

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const raw = serializer.serializeToString(svgRef.current);
    const blob = new Blob([raw], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${experimentCode.toLowerCase()}-${plotMode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hoveredPoint = analysis.points.find((p) => p.rowId === hoveredPointId) ?? null;

  const renderScatterPlot = () => {
    if (analysis.points.length === 0) {
      return (
        <text
          x={width / 2}
          y={height / 2}
          textAnchor="middle"
          fill="var(--sci-muted)"
          fontSize="12"
        >
          Add numeric rows in the Data Table to render live scatter &amp; OLS regression.
        </text>
      );
    }

    const xs = analysis.points.map((p) => p.x);
    const ys = analysis.points.map((p) => p.y);
    const rawMinX = Math.min(...xs);
    const rawMaxX = Math.max(...xs);
    const rawMinY = Math.min(...ys);
    const rawMaxY = Math.max(...ys);

    const spanX = rawMaxX - rawMinX || 1;
    const spanY = rawMaxY - rawMinY || 1;
    const minX = rawMinX - spanX * 0.08;
    const maxX = rawMaxX + spanX * 0.08;
    const minY = rawMinY - spanY * 0.12;
    const maxY = rawMaxY + spanY * 0.12;

    const scaleX = (x: number) => pad.left + ((x - minX) / (maxX - minX)) * plotW;
    const scaleY = (y: number) => pad.top + plotH - ((y - minY) / (maxY - minY)) * plotH;

    const xTicks = computeTicks(rawMinX, rawMaxX, 5);
    const yTicks = computeTicks(rawMinY, rawMaxY, 5);

    const reg = analysis.regression;
    const regLine =
      reg !== null
        ? {
            x1: scaleX(rawMinX),
            y1: scaleY(reg.intercept + reg.slope * rawMinX),
            x2: scaleX(rawMaxX),
            y2: scaleY(reg.intercept + reg.slope * rawMaxX),
          }
        : null;

    return (
      <>
        {/* Horizontal & vertical gridlines */}
        {yTicks.map((t, i) => {
          const cy = scaleY(t);
          return (
            <g key={`y-${i}`}>
              <line
                x1={pad.left}
                y1={cy}
                x2={width - pad.right}
                y2={cy}
                stroke="var(--sci-border)"
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 8}
                y={cy + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="var(--sci-muted)"
                className="sci-mono"
              >
                {formatAxisTick(t)}
              </text>
            </g>
          );
        })}

        {xTicks.map((t, i) => {
          const cx = scaleX(t);
          return (
            <g key={`x-${i}`}>
              <line
                x1={cx}
                y1={pad.top}
                x2={cx}
                y2={height - pad.bottom}
                stroke="var(--sci-border)"
                strokeDasharray="3 3"
              />
              <text
                x={cx}
                y={height - pad.bottom + 16}
                textAnchor="middle"
                fontSize="10"
                fill="var(--sci-muted)"
                className="sci-mono"
              >
                {formatAxisTick(t)}
              </text>
            </g>
          );
        })}

        {/* Axes */}
        <line
          x1={pad.left}
          y1={pad.top}
          x2={pad.left}
          y2={height - pad.bottom}
          stroke="var(--sci-border-strong)"
          strokeWidth="1.2"
        />
        <line
          x1={pad.left}
          y1={height - pad.bottom}
          x2={width - pad.right}
          y2={height - pad.bottom}
          stroke="var(--sci-border-strong)"
          strokeWidth="1.2"
        />

        {/* Least-squares OLS regression line */}
        {regLine && (
          <line
            x1={regLine.x1}
            y1={regLine.y1}
            x2={regLine.x2}
            y2={regLine.y2}
            stroke="#14b8a6"
            strokeWidth="2.2"
            strokeDasharray="6 4"
          />
        )}

        {/* Data points */}
        {analysis.points.map((pt) => {
          const cx = scaleX(pt.x);
          const cy = scaleY(pt.y);
          const color = groupColorMap.get(pt.group) ?? '#0f766e';
          const isHovered = hoveredPointId === pt.rowId;
          return (
            <circle
              key={pt.rowId}
              cx={cx}
              cy={cy}
              r={isHovered ? 7 : 5}
              fill={color}
              fillOpacity={isHovered ? 1 : 0.88}
              stroke="var(--sci-surface)"
              strokeWidth="1.5"
              style={{ cursor: 'pointer', transition: 'r 0.12s ease' }}
              onMouseEnter={() => setHoveredPointId(pt.rowId)}
              onMouseLeave={() => setHoveredPointId(null)}
            >
              <title>{`${pt.group}: x=${pt.x}, y=${pt.y}`}</title>
            </circle>
          );
        })}

        {/* Regression equation annotation */}
        {reg && (
          <text
            x={width - pad.right - 4}
            y={pad.top - 12}
            textAnchor="end"
            fontSize="10.5"
            fill="var(--sci-muted)"
            className="sci-mono"
          >
            {`y = ${formatStatNumber(reg.slope, 2)}x ${reg.intercept >= 0 ? '+' : '−'} ${formatStatNumber(Math.abs(reg.intercept), 2)}  |  r = ${formatStatNumber(reg.r, 3)}  |  R² = ${formatStatNumber(reg.rSquared, 3)}`}
          </text>
        )}

        {/* Axis labels */}
        <text
          x={pad.left + plotW / 2}
          y={height - 10}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="var(--sci-fg)"
        >
          {xLabel}
        </text>
        <text
          x={16}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="var(--sci-fg)"
          transform={`rotate(-90, 16, ${pad.top + plotH / 2})`}
        >
          {yLabel}
        </text>
      </>
    );
  };

  const renderGroupBarPlot = () => {
    const groups = analysis.groups;
    if (groups.length === 0) {
      return (
        <text
          x={width / 2}
          y={height / 2}
          textAnchor="middle"
          fill="var(--sci-muted)"
          fontSize="12"
        >
          No numeric observations available to plot group means.
        </text>
      );
    }

    const tops = groups.map((g) => {
      const err = errorBarKind === 'sem' ? g.stats.sem : g.stats.sd;
      return g.stats.mean + err;
    });
    const bottoms = groups.map((g) => {
      const err = errorBarKind === 'sem' ? g.stats.sem : g.stats.sd;
      return Math.min(0, g.stats.mean - err);
    });
    const minY = Math.min(0, ...bottoms);
    const maxY = Math.max(...tops, 1) * 1.18;
    const yTicks = computeTicks(minY, maxY, 5);
    const scaleY = (y: number) => pad.top + plotH - ((y - minY) / (maxY - minY)) * plotH;
    const zeroY = scaleY(0);

    const slotW = plotW / groups.length;
    const barW = Math.min(84, slotW * 0.48);

    return (
      <>
        {yTicks.map((t, i) => {
          const cy = scaleY(t);
          return (
            <g key={`by-${i}`}>
              <line
                x1={pad.left}
                y1={cy}
                x2={width - pad.right}
                y2={cy}
                stroke="var(--sci-border)"
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 8}
                y={cy + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="var(--sci-muted)"
                className="sci-mono"
              >
                {formatAxisTick(t)}
              </text>
            </g>
          );
        })}

        <line
          x1={pad.left}
          y1={pad.top}
          x2={pad.left}
          y2={height - pad.bottom}
          stroke="var(--sci-border-strong)"
          strokeWidth="1.2"
        />
        <line
          x1={pad.left}
          y1={zeroY}
          x2={width - pad.right}
          y2={zeroY}
          stroke="var(--sci-border-strong)"
          strokeWidth="1.2"
        />

        {groups.map((g, idx) => {
          const centerX = pad.left + slotW * idx + slotW / 2;
          const color = GROUP_COLORS[idx % GROUP_COLORS.length];
          const err = errorBarKind === 'sem' ? g.stats.sem : g.stats.sd;
          const barTop = scaleY(Math.max(0, g.stats.mean));
          const barBottom = scaleY(Math.min(0, g.stats.mean));
          const barH = Math.max(2, barBottom - barTop);
          const errTopY = scaleY(g.stats.mean + err);
          const errBotY = scaleY(g.stats.mean - err);

          return (
            <g key={g.group}>
              <rect
                x={centerX - barW / 2}
                y={barTop}
                width={barW}
                height={barH}
                rx="4"
                fill={color}
                fillOpacity="0.82"
              />
              {/* Error bar I-beam */}
              <line
                x1={centerX}
                y1={errTopY}
                x2={centerX}
                y2={errBotY}
                stroke="var(--sci-fg)"
                strokeWidth="1.6"
              />
              <line
                x1={centerX - 8}
                y1={errTopY}
                x2={centerX + 8}
                y2={errTopY}
                stroke="var(--sci-fg)"
                strokeWidth="1.6"
              />
              <line
                x1={centerX - 8}
                y1={errBotY}
                x2={centerX + 8}
                y2={errBotY}
                stroke="var(--sci-fg)"
                strokeWidth="1.6"
              />
              <text
                x={centerX}
                y={errTopY - 7}
                textAnchor="middle"
                fontSize="10"
                fill="var(--sci-fg)"
                className="sci-mono"
              >
                {`${formatStatNumber(g.stats.mean, 2)} ± ${formatStatNumber(err, 2)}`}
              </text>
              <text
                x={centerX}
                y={height - pad.bottom + 16}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="var(--sci-fg)"
              >
                {g.group}
              </text>
              <text
                x={centerX}
                y={height - pad.bottom + 30}
                textAnchor="middle"
                fontSize="10"
                fill="var(--sci-muted)"
                className="sci-mono"
              >
                {`n = ${g.stats.n}`}
              </text>
            </g>
          );
        })}

        {/* Welch t-test annotation */}
        {analysis.welchTTest && (
          <text
            x={width - pad.right - 4}
            y={pad.top - 12}
            textAnchor="end"
            fontSize="10.5"
            fill="var(--sci-muted)"
            className="sci-mono"
          >
            {`Welch t(${analysis.welchTTest.df.toFixed(1)}) = ${formatStatNumber(analysis.welchTTest.tStat, 2)}, p = ${formatPValue(analysis.welchTTest.pValue)} (${errorBarKind.toUpperCase()} bars)`}
          </text>
        )}

        <text
          x={16}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="var(--sci-fg)"
          transform={`rotate(-90, 16, ${pad.top + plotH / 2})`}
        >
          {yLabel}
        </text>
      </>
    );
  };

  const renderHistogramPlot = () => {
    const bins = analysis.histogram;
    if (bins.length === 0 || !analysis.yStats) {
      return (
        <text
          x={width / 2}
          y={height / 2}
          textAnchor="middle"
          fill="var(--sci-muted)"
          fontSize="12"
        >
          No numeric data available for distribution histogram.
        </text>
      );
    }

    const maxCount = Math.max(...bins.map((b) => b.count), 1);
    const minVal = bins[0].start;
    const maxVal = bins[bins.length - 1].end;
    const span = maxVal - minVal || 1;
    const scaleX = (v: number) => pad.left + ((v - minVal) / span) * plotW;
    const scaleY = (c: number) => pad.top + plotH - (c / (maxCount * 1.15)) * plotH;
    const yTicks = computeTicks(0, Math.ceil(maxCount * 1.15), 5);

    const meanX = scaleX(analysis.yStats.mean);
    const medianX = scaleX(analysis.yStats.median);

    return (
      <>
        {yTicks.map((t, i) => {
          const cy = scaleY(t);
          return (
            <g key={`hy-${i}`}>
              <line
                x1={pad.left}
                y1={cy}
                x2={width - pad.right}
                y2={cy}
                stroke="var(--sci-border)"
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 8}
                y={cy + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="var(--sci-muted)"
                className="sci-mono"
              >
                {t.toFixed(0)}
              </text>
            </g>
          );
        })}

        <line
          x1={pad.left}
          y1={pad.top}
          x2={pad.left}
          y2={height - pad.bottom}
          stroke="var(--sci-border-strong)"
          strokeWidth="1.2"
        />
        <line
          x1={pad.left}
          y1={height - pad.bottom}
          x2={width - pad.right}
          y2={height - pad.bottom}
          stroke="var(--sci-border-strong)"
          strokeWidth="1.2"
        />

        {bins.map((bin, idx) => {
          const x0 = scaleX(bin.start);
          const x1 = scaleX(bin.end);
          const w = Math.max(4, x1 - x0 - 3);
          const yTop = scaleY(bin.count);
          const h = height - pad.bottom - yTop;
          return (
            <g key={`bin-${idx}`}>
              <rect
                x={x0 + 1.5}
                y={yTop}
                width={w}
                height={Math.max(0, h)}
                rx="3"
                fill="#0f766e"
                fillOpacity="0.72"
              >
                <title>{`${bin.label}: ${bin.count} samples`}</title>
              </rect>
              {bin.count > 0 && (
                <text
                  x={x0 + 1.5 + w / 2}
                  y={yTop - 5}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--sci-muted)"
                  className="sci-mono"
                >
                  {bin.count}
                </text>
              )}
              <text
                x={x0 + 1.5 + w / 2}
                y={height - pad.bottom + 15}
                textAnchor="middle"
                fontSize="9.5"
                fill="var(--sci-muted)"
                className="sci-mono"
              >
                {bin.start.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Mean & Median reference markers */}
        <line
          x1={meanX}
          y1={pad.top}
          x2={meanX}
          y2={height - pad.bottom}
          stroke="#d97706"
          strokeWidth="2"
          strokeDasharray="5 3"
        />
        <line
          x1={medianX}
          y1={pad.top}
          x2={medianX}
          y2={height - pad.bottom}
          stroke="#4f46e5"
          strokeWidth="2"
          strokeDasharray="2 3"
        />

        <text
          x={width - pad.right - 4}
          y={pad.top - 12}
          textAnchor="end"
          fontSize="10.5"
          fill="var(--sci-muted)"
          className="sci-mono"
        >
          {`Mean = ${formatStatNumber(analysis.yStats.mean, 2)} (dashed)  |  Median = ${formatStatNumber(analysis.yStats.median, 2)} (dotted)`}
        </text>

        <text
          x={pad.left + plotW / 2}
          y={height - 10}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="var(--sci-fg)"
        >
          {yLabel}
        </text>
        <text
          x={16}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="var(--sci-fg)"
          transform={`rotate(-90, 16, ${pad.top + plotH / 2})`}
        >
          Frequency (n)
        </text>
      </>
    );
  };

  return (
    <div className="sci-card rounded-xl p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: 'var(--sci-fg)' }}>
            SVG Scientific Plotter
          </h3>
          <p className="text-[11px]" style={{ color: 'var(--sci-muted)' }}>
            Updates instantaneously from live numeric table edits
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg p-0.5 text-xs"
            style={{ backgroundColor: 'var(--sci-subtle)' }}
          >
            {(
              [
                ['scatter', 'Scatter + OLS'],
                ['bar', 'Group Bars'],
                ['histogram', 'Histogram'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPlotMode(mode)}
                className="rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors"
                style={{
                  backgroundColor:
                    plotMode === mode ? 'var(--sci-surface-elevated)' : 'transparent',
                  color: plotMode === mode ? 'var(--sci-fg)' : 'var(--sci-muted)',
                  boxShadow: plotMode === mode ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {plotMode === 'bar' && (
            <div
              className="inline-flex rounded-lg p-0.5 text-[11px]"
              style={{ backgroundColor: 'var(--sci-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setErrorBarKind('sem')}
                className="rounded px-2 py-0.5 font-semibold"
                style={{
                  backgroundColor:
                    errorBarKind === 'sem' ? 'var(--sci-surface-elevated)' : 'transparent',
                  color: errorBarKind === 'sem' ? 'var(--sci-fg)' : 'var(--sci-muted)',
                }}
              >
                ±SEM
              </button>
              <button
                type="button"
                onClick={() => setErrorBarKind('sd')}
                className="rounded px-2 py-0.5 font-semibold"
                style={{
                  backgroundColor:
                    errorBarKind === 'sd' ? 'var(--sci-surface-elevated)' : 'transparent',
                  color: errorBarKind === 'sd' ? 'var(--sci-fg)' : 'var(--sci-muted)',
                }}
              >
                ±SD
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportSvg}
            className="sci-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium"
          >
            <Download className="h-3 w-3" />
            SVG
          </button>
        </div>
      </div>

      {/* Legend & Hover Telemetry */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          {uniqueGroups.map((g) => (
            <span key={g} className="inline-flex items-center gap-1.5 font-medium">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: groupColorMap.get(g) ?? '#0f766e' }}
              />
              <span style={{ color: 'var(--sci-muted)' }}>{g}</span>
            </span>
          ))}
        </div>
        {hoveredPoint && plotMode === 'scatter' && (
          <span className="sci-mono sci-pill-teal rounded px-2 py-0.5 text-[10.5px] font-semibold">
            {hoveredPoint.group}: x = {hoveredPoint.x}, y = {hoveredPoint.y}
          </span>
        )}
      </div>

      <svg
        ref={svgRef}
        data-testid="sci-plot-svg"
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full rounded-lg"
        style={{ backgroundColor: 'var(--sci-table-even)' }}
        role="img"
        aria-label={`Scientific ${plotMode} plot for ${experimentCode}`}
      >
        {plotMode === 'scatter'
          ? renderScatterPlot()
          : plotMode === 'bar'
            ? renderGroupBarPlot()
            : renderHistogramPlot()}
      </svg>
    </div>
  );
}
