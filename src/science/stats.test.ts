import { describe, expect, it } from 'vitest';
import { SEEDED_EXPERIMENTS } from './seed';
import {
  analyzeExperimentDataset,
  computeDescriptiveStats,
  computeHistogram,
  computeLinearRegression,
  computeWelchTTest,
  studentTTwoTailedPValue,
} from './stats';

describe('OpenScience statistical engine (src/science/stats.ts)', () => {
  it('computes exact descriptive statistics (mean, median, sample SD, SEM, quartiles)', () => {
    const stats = computeDescriptiveStats([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(stats).not.toBeNull();
    expect(stats!.n).toBe(8);
    expect(stats!.mean).toBeCloseTo(5.0, 10);
    expect(stats!.median).toBeCloseTo(4.5, 10);
    // Sample variance = sum((x-5)^2) / 7 = 32 / 7 = 4.5714285714
    expect(stats!.variance).toBeCloseTo(32 / 7, 10);
    expect(stats!.sd).toBeCloseTo(Math.sqrt(32 / 7), 10);
    expect(stats!.sem).toBeCloseTo(Math.sqrt(32 / 7) / Math.sqrt(8), 10);
    expect(stats!.min).toBe(2);
    expect(stats!.max).toBe(9);
    expect(stats!.q1).toBeCloseTo(4, 10);
    expect(stats!.q3).toBeCloseTo(5.5, 10);

    expect(computeDescriptiveStats([])).toBeNull();
  });

  it('computes exact Pearson r, R², OLS slope, intercept, and SE(slope)', () => {
    // Exact line y = 2.5x + 3.0
    const perfect = computeLinearRegression([1, 2, 3, 4, 5], [5.5, 8.0, 10.5, 13.0, 15.5]);
    expect(perfect).not.toBeNull();
    expect(perfect!.slope).toBeCloseTo(2.5, 10);
    expect(perfect!.intercept).toBeCloseTo(3.0, 10);
    expect(perfect!.r).toBeCloseTo(1.0, 10);
    expect(perfect!.rSquared).toBeCloseTo(1.0, 10);
    expect(perfect!.stdErrorSlope).toBeCloseTo(0, 10);

    // Negative noisy relationship
    const noisy = computeLinearRegression([10, 20, 30, 40, 50], [92, 81, 69, 62, 48]);
    expect(noisy).not.toBeNull();
    expect(noisy!.slope).toBeCloseTo(-1.07, 4);
    expect(noisy!.intercept).toBeCloseTo(102.5, 4);
    expect(noisy!.r).toBeLessThan(-0.99);
    expect(noisy!.rSquared).toBeGreaterThan(0.98);
    expect(noisy!.stdErrorSlope).toBeGreaterThan(0);

    // Constant X returns null
    expect(computeLinearRegression([5, 5, 5], [1, 2, 3])).toBeNull();
  });

  it('computes exact Student-t two-tailed p-values against analytical reference tables', () => {
    expect(studentTTwoTailedPValue(0, 10)).toBe(1);
    // Critical t for df=10, alpha=0.05 (two-tailed) is 2.22813885
    expect(studentTTwoTailedPValue(2.22813885, 10)).toBeCloseTo(0.05, 4);
    // Critical t for df=20, alpha=0.01 (two-tailed) is 2.84534
    expect(studentTTwoTailedPValue(2.84534, 20)).toBeCloseTo(0.01, 4);
    // Large df approaches normal z=1.96 => p ~ 0.05
    expect(studentTTwoTailedPValue(1.96, 1000)).toBeCloseTo(0.05028, 3);
  });

  it('computes exact Welch two-sample t-test (tStat, Welch-Satterthwaite df, pValue, Cohen d)', () => {
    // Classic unequal-variance samples
    const a = [27.5, 21.0, 19.0, 23.6, 17.0, 17.9, 16.9, 20.1, 21.9, 22.6];
    const b = [14.2, 13.5, 15.1, 14.8, 12.9, 13.8, 14.6, 15.2];
    const res = computeWelchTTest(a, b, 'Treatment', 'Control');
    expect(res).not.toBeNull();
    expect(res!.nA).toBe(10);
    expect(res!.nB).toBe(8);
    expect(res!.meanA).toBeCloseTo(20.75, 4);
    expect(res!.meanB).toBeCloseTo(14.2625, 4);
    expect(res!.meanDiff).toBeCloseTo(6.4875, 4);
    expect(res!.tStat).toBeGreaterThan(5.5);
    expect(res!.df).toBeGreaterThan(9.5);
    expect(res!.df).toBeLessThan(12.5);
    expect(res!.pValue).toBeLessThan(0.001);
    expect(res!.significant05).toBe(true);
    expect(res!.cohensD).toBeGreaterThan(2.0);

    // Identical groups produce t=0, p=1
    const same = computeWelchTTest([5, 6, 7], [5, 6, 7]);
    expect(same!.tStat).toBeCloseTo(0, 10);
    expect(same!.pValue).toBeCloseTo(1, 10);
    expect(same!.significant05).toBe(false);
  });

  it('bins numeric distributions into histograms with conserved total count', () => {
    const values = [1, 2, 2.5, 3, 4.1, 5.5, 6, 7.2, 8.8, 9.9];
    const bins = computeHistogram(values, 5);
    expect(bins).toHaveLength(5);
    const total = bins.reduce((sum, b) => sum + b.count, 0);
    expect(total).toBe(values.length);

    const constantBins = computeHistogram([42, 42, 42]);
    expect(constantBins).toHaveLength(1);
    expect(constantBins[0].count).toBe(3);
  });

  it('produces valid end-to-end analyses across all 3 seeded research experiments', () => {
    expect(SEEDED_EXPERIMENTS).toHaveLength(3);

    // EXP-001 Enzyme Kinetics: positive correlation
    const ek = analyzeExperimentDataset(SEEDED_EXPERIMENTS[0].dataset);
    expect(ek.yStats?.n).toBe(14);
    expect(ek.regression?.r).toBeGreaterThan(0.7);
    expect(ek.welchTTest?.groupA).toBe('Control');
    expect(ek.welchTTest?.groupB).toBe('Inhibitor');

    // EXP-002 Perovskite Thermal Stability: negative correlation & significant 2D passivation advantage
    const pv = analyzeExperimentDataset(SEEDED_EXPERIMENTS[1].dataset);
    expect(pv.regression?.slope).toBeLessThan(0);
    expect(pv.welchTTest?.significant05).toBe(true);
    expect(pv.welchTTest!.meanA).toBeGreaterThan(pv.welchTTest!.meanB);

    // EXP-003 Sleep Restriction PVT: strong positive slope with hours awake
    const sl = analyzeExperimentDataset(SEEDED_EXPERIMENTS[2].dataset);
    expect(sl.regression?.r).toBeGreaterThan(0.8);
    expect(sl.regression?.slope).toBeGreaterThan(4);
  });
});
