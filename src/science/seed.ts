import type { Citation, Experiment, WorkbenchState } from './types';

export const WORKBENCH_STORAGE_KEY = 'openscience.workbench.v1';

export const SEEDED_CITATIONS: readonly Citation[] = [
  {
    id: 'cit-michaelis-1913',
    bibtexKey: 'michaelis1913kinetik',
    entryType: 'article',
    title: 'Die Kinetik der Invertinwirkung (The Kinetics of Invertase Action)',
    authors: 'Michaelis, Leonor and Menten, Maud Leonora',
    journal: 'Biochemische Zeitschrift',
    year: 1913,
    volume: '49',
    pages: '333--369',
    doi: '10.1021/bi201284u',
    abstract:
      'Foundational kinetic model relating initial enzymatic reaction velocity v0 to substrate concentration [S] via maximum velocity Vmax and Michaelis constant Km.',
    notes: 'Reference curve baseline for EXP-001 competitive inhibition assay.',
    tags: ['biochemistry', 'enzyme-kinetics', 'michaelis-menten'],
  },
  {
    id: 'cit-lineweaver-1934',
    bibtexKey: 'lineweaver1934determination',
    entryType: 'article',
    title: 'The Determination of Enzyme Dissociation Constants',
    authors: 'Lineweaver, Hans and Burk, Dean',
    journal: 'Journal of the American Chemical Society',
    year: 1934,
    volume: '56',
    pages: '658--666',
    doi: '10.1021/ja01318a036',
    abstract:
      'Introduces double-reciprocal graphical analysis for distinguishing competitive, non-competitive, and uncompetitive enzyme inhibition modes.',
    notes: 'Compare apparent Km shift under 25 uM competitive inhibitor.',
    tags: ['biochemistry', 'inhibition', 'methods'],
  },
  {
    id: 'cit-kojima-2009',
    bibtexKey: 'kojima2009organometal',
    entryType: 'article',
    title: 'Organometal Halide Perovskites as Visible-Light Sensitizers for Photovoltaic Cells',
    authors: 'Kojima, Akihiro and Teshima, Kenjiro and Shirai, Yasuo and Miyasaka, Tsutomu',
    journal: 'Journal of the American Chemical Society',
    year: 2009,
    volume: '131',
    pages: '6050--6051',
    doi: '10.1021/ja809598r',
    abstract:
      'First demonstration of methylammonium lead halide perovskite nanoparticles as photoactive absorbers in solar cells.',
    notes: 'Baseline MAPbI3 absorber chemistry for EXP-002 thermal sweep.',
    tags: ['perovskite', 'photovoltaics', 'materials'],
  },
  {
    id: 'cit-green-2014',
    bibtexKey: 'green2014emergence',
    entryType: 'article',
    title: 'The emergence of perovskite solar cells',
    authors: 'Green, Martin A. and Ho-Baillie, Anita and Snaith, Henry J.',
    journal: 'Nature Photonics',
    year: 2014,
    volume: '8',
    pages: '506--514',
    doi: '10.1038/nphoton.2014.134',
    abstract:
      'Reviews rapid efficiency progress in hybrid halide perovskites alongside thermal, moisture, and ion-migration degradation pathways.',
    notes: 'Highlights surface defect passivation as primary lever against 85 C thermal loss.',
    tags: ['perovskite', 'stability', 'review'],
  },
  {
    id: 'cit-dinges-1985',
    bibtexKey: 'dinges1985microcomputer',
    entryType: 'article',
    title: 'Microcomputer analyses of performance on a portable, simple visual RT task during sustained operations',
    authors: 'Dinges, David F. and Powell, John W.',
    journal: 'Behavior Research Methods, Instruments, & Computers',
    year: 1985,
    volume: '17',
    pages: '652--655',
    doi: '10.3758/BF03200977',
    abstract:
      'Establishes the 10-minute Psychomotor Vigilance Task (PVT) as a sensitive, practice-free measure of sustained attention under sleep loss.',
    notes: 'PVT-10ms protocol parameters adopted in EXP-003.',
    tags: ['neuroscience', 'sleep', 'pvt'],
  },
  {
    id: 'cit-vandongen-2003',
    bibtexKey: 'vandongen2003cumulative',
    entryType: 'article',
    title: 'The Cumulative Cost of Additional Wakefulness: Dose-Response Effects on Neurobehavioral Functions and Sleep Physiology',
    authors: 'Van Dongen, Hans P. A. and Maislin, Greg and Mullington, Janet M. and Dinges, David F.',
    journal: 'Sleep',
    year: 2003,
    volume: '26',
    pages: '117--126',
    doi: '10.1093/sleep/26.2.117',
    abstract:
      'Demonstrates dose-dependent neurobehavioral performance deficits across chronic sleep restriction and total sleep deprivation with minimal subjective awareness.',
    notes: 'Primary comparator for reaction-time slope per hour awake in EXP-003.',
    tags: ['neuroscience', 'sleep-restriction', 'human-trial'],
  },
];

export const SEEDED_EXPERIMENTS: readonly Experiment[] = [
  {
    id: 'exp-enzyme-kinetics',
    code: 'EXP-001',
    domain: 'Biochemistry',
    title: 'Enzyme Kinetics Michaelis-Menten Assay',
    hypothesis:
      'Increasing substrate concentration [S] (0.5–25 mM) increases initial reaction velocity v0 toward Vmax, while 25 uM competitive inhibitor significantly lowers mean initial velocity across matched [S] levels.',
    independentVar: 'Substrate Concentration [S] (mM) & Inhibitor Condition',
    dependentVar: 'Initial Velocity v0 (umol/min)',
    controlCondition: 'Vehicle buffer (0 uM inhibitor) at pH 7.4, 25.0 C',
    status: 'Analyzed',
    protocol: [
      { id: 'step-ek-1', text: 'Equilibrate 50 mM Tris-HCl buffer (pH 7.4) to 25.0 C in spectrophotometer cuvettes.', done: true },
      { id: 'step-ek-2', text: 'Prepare serial substrate dilutions [S] from 0.5 mM to 25.0 mM in duplicate.', done: true },
      { id: 'step-ek-3', text: 'Pre-incubate inhibitor wells with 25 uM competitive analog for 5 minutes prior to initiation.', done: true },
      { id: 'step-ek-4', text: 'Initiate reaction with 10 nM purified enzyme and record linear absorbance slope over first 60 s.', done: true },
      { id: 'step-ek-5', text: 'Verify Michaelis-Menten apparent Km shift against independent triplicate batch.', done: false },
    ],
    observations:
      'Linear absorbance slopes remained stable (R2 > 0.99 within individual kinetic traces) during the initial 60-second window. No substrate precipitation observed at 25 mM.',
    findings:
      'Control velocity rose from 14.2 to 86.4 umol/min across [S] = 0.5–25 mM; 25 uM inhibitor attenuated velocity across every sub-saturating substrate concentration while converging toward high-[S] capacity, consistent with competitive inhibition.',
    dataset: {
      columns: [
        { key: 'substrate_mM', label: 'Substrate [S]', unit: 'mM', kind: 'numeric' },
        { key: 'velocity_umol_min', label: 'Initial Velocity v0', unit: 'umol/min', kind: 'numeric' },
        { key: 'condition', label: 'Condition', kind: 'category' },
        { key: 'replicate', label: 'Replicate', kind: 'numeric' },
      ],
      xColumn: 'substrate_mM',
      yColumn: 'velocity_umol_min',
      groupColumn: 'condition',
      rows: [
        { id: 'ek-1', values: { substrate_mM: 0.5, velocity_umol_min: 14.2, condition: 'Control', replicate: 1 } },
        { id: 'ek-2', values: { substrate_mM: 1.5, velocity_umol_min: 32.8, condition: 'Control', replicate: 1 } },
        { id: 'ek-3', values: { substrate_mM: 3.0, velocity_umol_min: 51.4, condition: 'Control', replicate: 1 } },
        { id: 'ek-4', values: { substrate_mM: 6.0, velocity_umol_min: 66.9, condition: 'Control', replicate: 1 } },
        { id: 'ek-5', values: { substrate_mM: 10.0, velocity_umol_min: 76.2, condition: 'Control', replicate: 1 } },
        { id: 'ek-6', values: { substrate_mM: 16.0, velocity_umol_min: 82.5, condition: 'Control', replicate: 1 } },
        { id: 'ek-7', values: { substrate_mM: 25.0, velocity_umol_min: 86.4, condition: 'Control', replicate: 1 } },
        { id: 'ek-8', values: { substrate_mM: 0.5, velocity_umol_min: 6.8, condition: 'Inhibitor', replicate: 1 } },
        { id: 'ek-9', values: { substrate_mM: 1.5, velocity_umol_min: 16.9, condition: 'Inhibitor', replicate: 1 } },
        { id: 'ek-10', values: { substrate_mM: 3.0, velocity_umol_min: 27.5, condition: 'Inhibitor', replicate: 1 } },
        { id: 'ek-11', values: { substrate_mM: 6.0, velocity_umol_min: 41.2, condition: 'Inhibitor', replicate: 1 } },
        { id: 'ek-12', values: { substrate_mM: 10.0, velocity_umol_min: 52.6, condition: 'Inhibitor', replicate: 1 } },
        { id: 'ek-13', values: { substrate_mM: 16.0, velocity_umol_min: 62.1, condition: 'Inhibitor', replicate: 1 } },
        { id: 'ek-14', values: { substrate_mM: 25.0, velocity_umol_min: 70.4, condition: 'Inhibitor', replicate: 1 } },
      ],
    },
    citationIds: ['cit-michaelis-1913', 'cit-lineweaver-1934'],
    createdAt: '2026-11-28',
    updatedAt: '2026-12-16',
  },
  {
    id: 'exp-perovskite-thermal',
    code: 'EXP-002',
    domain: 'Materials Physics',
    title: 'Perovskite Solar Cell Thermal Stability Sweep',
    hypothesis:
      'Elevated annealing temperature (25–85 C, 24 h) linearly degrades MAPbI3 power conversion efficiency (PCE %), whereas phenethylammonium 2D-passivated devices retain significantly higher PCE than unpassivated controls.',
    independentVar: 'Annealing Temperature (C) & Surface Passivation',
    dependentVar: 'Power Conversion Efficiency PCE (%)',
    controlCondition: 'Unpassivated MAPbI3 reference cell under N2 atmosphere',
    status: 'Running',
    protocol: [
      { id: 'step-pv-1', text: 'Spin-coat 1.2 M MAPbI3 precursor on ITO/SnO2 substrates inside dry N2 glovebox.', done: true },
      { id: 'step-pv-2', text: 'Apply 5 mg/mL PEAI isopropanol treatment to 2D-Passivated cohort and anneal 10 min at 100 C.', done: true },
      { id: 'step-pv-3', text: 'Soak paired cohorts for 24 h at 25, 40, 55, 65, 75, and 85 C on calibrated hotplates.', done: true },
      { id: 'step-pv-4', text: 'Measure J-V curves under AM 1.5G (100 mW/cm2) solar simulator in reverse and forward scan.', done: false },
      { id: 'step-pv-5', text: 'Collect XRD spectra at 85 C to quantify PbI2 decomposition peak ratio.', done: false },
    ],
    observations:
      'Unpassivated films showed faint yellow edge discoloration beginning at 75 C, indicating partial organic cation volatilization. 2D-passivated films remained specular black across all temperatures.',
    findings:
      'Preliminary thermal sweep confirms steep negative correlation between annealing temperature and PCE, with 2D-Passivated cells preserving > 19.6% PCE even after 24 h at 85 C versus 12.1% for unpassivated controls.',
    dataset: {
      columns: [
        { key: 'temp_C', label: 'Annealing Temp', unit: 'C', kind: 'numeric' },
        { key: 'pce_pct', label: 'Efficiency PCE', unit: '%', kind: 'numeric' },
        { key: 'passivation', label: 'Surface Treatment', kind: 'category' },
        { key: 'voc_V', label: 'Open-Circuit Voc', unit: 'V', kind: 'numeric' },
      ],
      xColumn: 'temp_C',
      yColumn: 'pce_pct',
      groupColumn: 'passivation',
      rows: [
        { id: 'pv-1', values: { temp_C: 25, pce_pct: 23.8, passivation: '2D-Passivated', voc_V: 1.16 } },
        { id: 'pv-2', values: { temp_C: 40, pce_pct: 23.1, passivation: '2D-Passivated', voc_V: 1.15 } },
        { id: 'pv-3', values: { temp_C: 55, pce_pct: 22.4, passivation: '2D-Passivated', voc_V: 1.14 } },
        { id: 'pv-4', values: { temp_C: 65, pce_pct: 21.5, passivation: '2D-Passivated', voc_V: 1.13 } },
        { id: 'pv-5', values: { temp_C: 75, pce_pct: 20.7, passivation: '2D-Passivated', voc_V: 1.12 } },
        { id: 'pv-6', values: { temp_C: 85, pce_pct: 19.6, passivation: '2D-Passivated', voc_V: 1.10 } },
        { id: 'pv-7', values: { temp_C: 25, pce_pct: 21.2, passivation: 'Unpassivated', voc_V: 1.11 } },
        { id: 'pv-8', values: { temp_C: 40, pce_pct: 19.8, passivation: 'Unpassivated', voc_V: 1.09 } },
        { id: 'pv-9', values: { temp_C: 55, pce_pct: 17.6, passivation: 'Unpassivated', voc_V: 1.06 } },
        { id: 'pv-10', values: { temp_C: 65, pce_pct: 15.8, passivation: 'Unpassivated', voc_V: 1.03 } },
        { id: 'pv-11', values: { temp_C: 75, pce_pct: 13.9, passivation: 'Unpassivated', voc_V: 0.99 } },
        { id: 'pv-12', values: { temp_C: 85, pce_pct: 12.1, passivation: 'Unpassivated', voc_V: 0.95 } },
      ],
    },
    citationIds: ['cit-kojima-2009', 'cit-green-2014'],
    createdAt: '2026-12-04',
    updatedAt: '2026-12-17',
  },
  {
    id: 'exp-sleep-pvt',
    code: 'EXP-003',
    domain: 'Cognitive Neuroscience',
    title: 'Sleep Restriction Reaction-Time Trial',
    hypothesis:
      'Extended continuous wakefulness (4–32 hours awake) linearly increases median Psychomotor Vigilance Task (PVT) reaction time (ms), while 200 mg caffeine administration reduces mean reaction-time slowing compared to matched placebo.',
    independentVar: 'Hours Awake (h) & Intervention (Placebo vs Caffeine 200 mg)',
    dependentVar: 'Median PVT Reaction Time (ms)',
    controlCondition: 'Double-blind matched lactose placebo capsule at hour 16',
    status: 'Published',
    protocol: [
      { id: 'step-sl-1', text: 'Screen healthy adult participants (1-week actigraphy verifying 7.5–8.5 h habitual sleep).', done: true },
      { id: 'step-sl-2', text: 'Enforce 48 h pre-study caffeine washout and standardized lighting (< 50 lux).', done: true },
      { id: 'step-sl-3', text: 'Administer 10-min visual PVT battery every 4–6 hours across 32 h continuous wakefulness.', done: true },
      { id: 'step-sl-4', text: 'Deliver blinded 200 mg caffeine or placebo capsule at hour 16 post-awakening.', done: true },
      { id: 'step-sl-5', text: 'Export median reaction times, exclude false starts (< 100 ms), and run Welch t-test.', done: true },
    ],
    observations:
      'Both arms exhibited identical baseline alertness through hour 12 (~230–255 ms). Divergence widened sharply after circadian trough (hours 20–32), with lapses (> 500 ms) concentrated in the Placebo cohort.',
    findings:
      'Reaction time correlated strongly with hours awake (r > 0.80). Caffeine 200 mg reduced overall reaction-time drift relative to Placebo while not eliminating late-window fatigue beyond 28 hours awake.',
    dataset: {
      columns: [
        { key: 'hours_awake', label: 'Hours Awake', unit: 'h', kind: 'numeric' },
        { key: 'rt_ms', label: 'Median PVT RT', unit: 'ms', kind: 'numeric' },
        { key: 'arm', label: 'Trial Arm', kind: 'category' },
        { key: 'lapses', label: 'Lapses (>500ms)', kind: 'numeric' },
      ],
      xColumn: 'hours_awake',
      yColumn: 'rt_ms',
      groupColumn: 'arm',
      rows: [
        { id: 'sl-1', values: { hours_awake: 4, rt_ms: 234, arm: 'Placebo', lapses: 0 } },
        { id: 'sl-2', values: { hours_awake: 8, rt_ms: 248, arm: 'Placebo', lapses: 0 } },
        { id: 'sl-3', values: { hours_awake: 12, rt_ms: 266, arm: 'Placebo', lapses: 1 } },
        { id: 'sl-4', values: { hours_awake: 18, rt_ms: 318, arm: 'Placebo', lapses: 3 } },
        { id: 'sl-5', values: { hours_awake: 24, rt_ms: 374, arm: 'Placebo', lapses: 7 } },
        { id: 'sl-6', values: { hours_awake: 28, rt_ms: 412, arm: 'Placebo', lapses: 11 } },
        { id: 'sl-7', values: { hours_awake: 32, rt_ms: 446, arm: 'Placebo', lapses: 14 } },
        { id: 'sl-8', values: { hours_awake: 4, rt_ms: 231, arm: 'Caffeine_200mg', lapses: 0 } },
        { id: 'sl-9', values: { hours_awake: 8, rt_ms: 242, arm: 'Caffeine_200mg', lapses: 0 } },
        { id: 'sl-10', values: { hours_awake: 12, rt_ms: 254, arm: 'Caffeine_200mg', lapses: 0 } },
        { id: 'sl-11', values: { hours_awake: 18, rt_ms: 272, arm: 'Caffeine_200mg', lapses: 1 } },
        { id: 'sl-12', values: { hours_awake: 24, rt_ms: 298, arm: 'Caffeine_200mg', lapses: 2 } },
        { id: 'sl-13', values: { hours_awake: 28, rt_ms: 326, arm: 'Caffeine_200mg', lapses: 4 } },
        { id: 'sl-14', values: { hours_awake: 32, rt_ms: 352, arm: 'Caffeine_200mg', lapses: 6 } },
      ],
    },
    citationIds: ['cit-dinges-1985', 'cit-vandongen-2003'],
    createdAt: '2026-10-14',
    updatedAt: '2026-12-10',
  },
];

export function createDefaultWorkbenchState(): WorkbenchState {
  return {
    experiments: SEEDED_EXPERIMENTS.map((exp) => ({
      ...exp,
      protocol: exp.protocol.map((step) => ({ ...step })),
      citationIds: [...exp.citationIds],
      dataset: {
        ...exp.dataset,
        columns: exp.dataset.columns.map((c) => ({ ...c })),
        rows: exp.dataset.rows.map((r) => ({ ...r, values: { ...r.values } })),
      },
    })),
    citations: SEEDED_CITATIONS.map((c) => ({ ...c, tags: [...c.tags] })),
    activeExperimentId: SEEDED_EXPERIMENTS[0].id,
  };
}

export function loadWorkbenchState(): WorkbenchState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultWorkbenchState();
  }
  try {
    const raw = window.localStorage.getItem(WORKBENCH_STORAGE_KEY);
    if (!raw) return createDefaultWorkbenchState();
    const parsed = JSON.parse(raw) as Partial<WorkbenchState>;
    if (
      !parsed ||
      !Array.isArray(parsed.experiments) ||
      parsed.experiments.length === 0 ||
      !Array.isArray(parsed.citations)
    ) {
      return createDefaultWorkbenchState();
    }
    const activeExists = parsed.experiments.some((e) => e.id === parsed.activeExperimentId);
    return {
      experiments: parsed.experiments as Experiment[],
      citations: parsed.citations as Citation[],
      activeExperimentId: activeExists
        ? (parsed.activeExperimentId as string)
        : parsed.experiments[0].id,
    };
  } catch {
    return createDefaultWorkbenchState();
  }
}

export function saveWorkbenchState(state: WorkbenchState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(WORKBENCH_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function nextExperimentCode(experiments: readonly Experiment[]): string {
  let maxNum = 0;
  for (const exp of experiments) {
    const m = exp.code.match(/(\d+)$/);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `EXP-${String(maxNum + 1).padStart(3, '0')}`;
}
