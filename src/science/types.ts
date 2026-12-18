export type ExperimentStatus = 'Planned' | 'Running' | 'Analyzed' | 'Published';

export interface ProtocolStep {
  readonly id: string;
  readonly text: string;
  readonly done: boolean;
}

export interface DataColumn {
  readonly key: string;
  readonly label: string;
  readonly unit?: string;
  readonly kind: 'numeric' | 'category';
}

export interface DataRow {
  readonly id: string;
  readonly values: Readonly<Record<string, number | string>>;
}

export interface ExperimentDataset {
  readonly columns: readonly DataColumn[];
  readonly xColumn: string;
  readonly yColumn: string;
  readonly groupColumn?: string;
  readonly rows: readonly DataRow[];
}

export interface Experiment {
  readonly id: string;
  readonly code: string;
  readonly domain: string;
  readonly title: string;
  readonly hypothesis: string;
  readonly independentVar: string;
  readonly dependentVar: string;
  readonly controlCondition: string;
  readonly status: ExperimentStatus;
  readonly protocol: readonly ProtocolStep[];
  readonly observations: string;
  readonly findings: string;
  readonly dataset: ExperimentDataset;
  readonly citationIds: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type BibtexEntryType = 'article' | 'inproceedings' | 'book' | 'misc' | 'phdthesis';

export interface Citation {
  readonly id: string;
  readonly bibtexKey: string;
  readonly entryType: BibtexEntryType;
  readonly title: string;
  readonly authors: string;
  readonly journal: string;
  readonly year: number;
  readonly volume?: string;
  readonly pages?: string;
  readonly doi?: string;
  readonly url?: string;
  readonly abstract: string;
  readonly notes: string;
  readonly tags: readonly string[];
}

export interface WorkbenchState {
  readonly experiments: readonly Experiment[];
  readonly citations: readonly Citation[];
  readonly activeExperimentId: string;
}

export interface DescriptiveStats {
  readonly n: number;
  readonly mean: number;
  readonly median: number;
  readonly variance: number;
  readonly sd: number;
  readonly sem: number;
  readonly min: number;
  readonly max: number;
  readonly q1: number;
  readonly q3: number;
}

export interface LinearRegressionResult {
  readonly n: number;
  readonly slope: number;
  readonly intercept: number;
  readonly r: number;
  readonly rSquared: number;
  readonly stdErrorSlope: number;
}

export interface WelchTTestResult {
  readonly groupA: string;
  readonly groupB: string;
  readonly nA: number;
  readonly meanA: number;
  readonly sdA: number;
  readonly semA: number;
  readonly nB: number;
  readonly meanB: number;
  readonly sdB: number;
  readonly semB: number;
  readonly meanDiff: number;
  readonly tStat: number;
  readonly df: number;
  readonly pValue: number;
  readonly significant05: boolean;
  readonly cohensD: number;
}

export interface GroupSummary {
  readonly group: string;
  readonly stats: DescriptiveStats;
}

export interface HistogramBin {
  readonly start: number;
  readonly end: number;
  readonly count: number;
  readonly label: string;
}

export interface DatasetPoint {
  readonly rowId: string;
  readonly x: number;
  readonly y: number;
  readonly group: string;
}

export interface DatasetAnalysis {
  readonly xColumn: DataColumn | null;
  readonly yColumn: DataColumn | null;
  readonly groupColumn: DataColumn | null;
  readonly xStats: DescriptiveStats | null;
  readonly yStats: DescriptiveStats | null;
  readonly regression: LinearRegressionResult | null;
  readonly groups: readonly GroupSummary[];
  readonly welchTTest: WelchTTestResult | null;
  readonly histogram: readonly HistogramBin[];
  readonly points: readonly DatasetPoint[];
}
