import type {
  DatasetAnalysis,
  DatasetPoint,
  DescriptiveStats,
  ExperimentDataset,
  GroupSummary,
  HistogramBin,
  LinearRegressionResult,
  WelchTTestResult,
} from './types';

function percentileSorted(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = p * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] + frac * (sorted[hi] - sorted[lo]);
}

export function computeDescriptiveStats(values: readonly number[]): DescriptiveStats | null {
  const finite = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  const n = finite.length;
  if (n === 0) return null;

  const sorted = [...finite].sort((a, b) => a - b);
  let sum = 0;
  for (const v of finite) sum += v;
  const mean = sum / n;

  let sqDiffSum = 0;
  for (const v of finite) {
    const d = v - mean;
    sqDiffSum += d * d;
  }

  const variance = n > 1 ? sqDiffSum / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const sem = sd / Math.sqrt(n);

  return {
    n,
    mean,
    median: percentileSorted(sorted, 0.5),
    variance,
    sd,
    sem,
    min: sorted[0],
    max: sorted[n - 1],
    q1: percentileSorted(sorted, 0.25),
    q3: percentileSorted(sorted, 0.75),
  };
}

export function computeLinearRegression(
  xs: readonly number[],
  ys: readonly number[],
): LinearRegressionResult | null {
  const pairedX: number[] = [];
  const pairedY: number[] = [];
  const len = Math.min(xs.length, ys.length);
  for (let i = 0; i < len; i += 1) {
    const x = xs[i];
    const y = ys[i];
    if (Number.isFinite(x) && Number.isFinite(y)) {
      pairedX.push(x);
      pairedY.push(y);
    }
  }

  const n = pairedX.length;
  if (n < 2) return null;

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    sumX += pairedX[i];
    sumY += pairedY[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = pairedX[i] - meanX;
    const dy = pairedY[i] - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }

  if (sxx === 0) return null;

  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const denom = Math.sqrt(sxx * syy);
  const rawR = denom === 0 ? 0 : sxy / denom;
  const r = Math.max(-1, Math.min(1, rawR));
  const rSquared = r * r;

  let sse = 0;
  for (let i = 0; i < n; i += 1) {
    const residual = pairedY[i] - (intercept + slope * pairedX[i]);
    sse += residual * residual;
  }

  const stdErrorSlope = n > 2 ? Math.sqrt(Math.max(0, sse / (n - 2)) / sxx) : 0;

  return {
    n,
    slope,
    intercept,
    r,
    rSquared,
    stdErrorSlope,
  };
}

/**
 * Lanczos approximation for ln(Gamma(z)) with g=7, accurate to ~1e-13.
 */
function logGamma(z: number): number {
  const coeffs = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const shifted = z - 1;
  let x = coeffs[0];
  for (let i = 1; i < coeffs.length; i += 1) {
    x += coeffs[i] / (shifted + i);
  }
  const t = shifted + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

/**
 * Modified Lentz's algorithm for continued fraction of incomplete beta function.
 */
function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIter = 200;
  const eps = 3e-12;
  const fpMin = 1e-30;

  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIter; m += 1) {
    const m2 = 2 * m;
    // Even step
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;

    // Odd step
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < eps) break;
  }

  return h;
}

/**
 * Regularized incomplete beta function I_x(a, b).
 */
export function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
}

/**
 * Exact two-tailed p-value for Student's t distribution with `df` degrees of freedom.
 */
export function studentTTwoTailedPValue(tAbs: number, df: number): number {
  if (!Number.isFinite(tAbs) || !Number.isFinite(df) || df <= 0) return 1;
  if (tAbs === 0) return 1;
  const x = df / (df + tAbs * tAbs);
  const p = regularizedIncompleteBeta(df / 2, 0.5, x);
  return Math.max(0, Math.min(1, p));
}

export function computeWelchTTest(
  groupAValues: readonly number[],
  groupBValues: readonly number[],
  groupALabel: string = 'Group A',
  groupBLabel: string = 'Group B',
): WelchTTestResult | null {
  const statsA = computeDescriptiveStats(groupAValues);
  const statsB = computeDescriptiveStats(groupBValues);
  if (!statsA || !statsB || statsA.n < 2 || statsB.n < 2) {
    return null;
  }

  const se2A = statsA.variance / statsA.n;
  const se2B = statsB.variance / statsB.n;
  const se2Sum = se2A + se2B;
  const meanDiff = statsA.mean - statsB.mean;

  let tStat: number;
  let df: number;
  let pValue: number;

  if (se2Sum === 0) {
    df = statsA.n + statsB.n - 2;
    if (meanDiff === 0) {
      tStat = 0;
      pValue = 1;
    } else {
      tStat = meanDiff > 0 ? 1e6 : -1e6;
      pValue = 0;
    }
  } else {
    tStat = meanDiff / Math.sqrt(se2Sum);
    const denom = (se2A * se2A) / (statsA.n - 1) + (se2B * se2B) / (statsB.n - 1);
    df = denom > 0 ? (se2Sum * se2Sum) / denom : statsA.n + statsB.n - 2;
    pValue = studentTTwoTailedPValue(Math.abs(tStat), df);
  }

  const pooledVar =
    ((statsA.n - 1) * statsA.variance + (statsB.n - 1) * statsB.variance) /
    (statsA.n + statsB.n - 2);
  const pooledSd = Math.sqrt(Math.max(0, pooledVar));
  const cohensD = pooledSd > 0 ? meanDiff / pooledSd : 0;

  return {
    groupA: groupALabel,
    groupB: groupBLabel,
    nA: statsA.n,
    meanA: statsA.mean,
    sdA: statsA.sd,
    semA: statsA.sem,
    nB: statsB.n,
    meanB: statsB.mean,
    sdB: statsB.sd,
    semB: statsB.sem,
    meanDiff,
    tStat,
    df,
    pValue,
    significant05: pValue < 0.05,
    cohensD,
  };
}

export function computeHistogram(
  values: readonly number[],
  requestedBins?: number,
): readonly HistogramBin[] {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return [];

  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const autoBins = Math.max(4, Math.min(10, Math.ceil(Math.sqrt(finite.length)) + 1));
  const binCount =
    requestedBins && requestedBins >= 2 ? Math.min(20, Math.floor(requestedBins)) : autoBins;

  if (min === max) {
    return [
      {
        start: min - 0.5,
        end: max + 0.5,
        count: finite.length,
        label: min.toFixed(1),
      },
    ];
  }

  const width = (max - min) / binCount;
  const counts = new Array<number>(binCount).fill(0);
  for (const v of finite) {
    const idx = Math.min(binCount - 1, Math.floor((v - min) / width));
    counts[idx] += 1;
  }

  return counts.map((count, i) => {
    const start = min + i * width;
    const end = i === binCount - 1 ? max : min + (i + 1) * width;
    return {
      start,
      end,
      count,
      label: `${start.toFixed(1)}–${end.toFixed(1)}`,
    };
  });
}

function toFiniteNumber(raw: number | string | undefined): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function analyzeExperimentDataset(dataset: ExperimentDataset): DatasetAnalysis {
  const xColumn = dataset.columns.find((c) => c.key === dataset.xColumn) ?? null;
  const yColumn = dataset.columns.find((c) => c.key === dataset.yColumn) ?? null;
  const groupColumn = dataset.groupColumn
    ? dataset.columns.find((c) => c.key === dataset.groupColumn) ?? null
    : null;

  const xs: number[] = [];
  const ys: number[] = [];
  const pairedX: number[] = [];
  const pairedY: number[] = [];
  const points: DatasetPoint[] = [];
  const groupMap = new Map<string, number[]>();

  for (const row of dataset.rows) {
    const xVal = xColumn ? toFiniteNumber(row.values[xColumn.key]) : null;
    const yVal = yColumn ? toFiniteNumber(row.values[yColumn.key]) : null;
    const groupVal = groupColumn
      ? String(row.values[groupColumn.key] ?? 'Unassigned').trim() || 'Unassigned'
      : 'All Samples';

    if (xVal !== null) xs.push(xVal);
    if (yVal !== null) {
      ys.push(yVal);
      const bucket = groupMap.get(groupVal) ?? [];
      bucket.push(yVal);
      groupMap.set(groupVal, bucket);
    }
    if (xVal !== null && yVal !== null) {
      pairedX.push(xVal);
      pairedY.push(yVal);
      points.push({ rowId: row.id, x: xVal, y: yVal, group: groupVal });
    }
  }

  const groups: GroupSummary[] = [];
  for (const [group, vals] of groupMap.entries()) {
    const stats = computeDescriptiveStats(vals);
    if (stats) {
      groups.push({ group, stats });
    }
  }

  let welchTTest: WelchTTestResult | null = null;
  if (groupColumn && groups.length >= 2) {
    const first = groups[0];
    const second = groups[1];
    const valsA = groupMap.get(first.group) ?? [];
    const valsB = groupMap.get(second.group) ?? [];
    welchTTest = computeWelchTTest(valsA, valsB, first.group, second.group);
  }

  return {
    xColumn,
    yColumn,
    groupColumn,
    xStats: computeDescriptiveStats(xs),
    yStats: computeDescriptiveStats(ys),
    regression: computeLinearRegression(pairedX, pairedY),
    groups,
    welchTTest,
    histogram: computeHistogram(ys),
    points,
  };
}

export function formatStatNumber(value: number | null | undefined, digits: number = 3): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1000 || (Math.abs(value) > 0 && Math.abs(value) < 0.001)) {
    return value.toExponential(2);
  }
  return value.toFixed(digits);
}

export function formatPValue(p: number | null | undefined): string {
  if (p === null || p === undefined || !Number.isFinite(p)) return '—';
  if (p < 0.0001) return '< 0.0001';
  if (p < 0.001) return p.toFixed(4);
  return p.toFixed(3);
}
