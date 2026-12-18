import type { NimiLocalAppTextMessage } from '@nimiplatform/sdk/app';
import type {
  DataColumn,
  DataRow,
  DatasetAnalysis,
  Experiment,
} from '@/science/types';

export const SAMPLE_RESEARCH_QUESTION =
  'Does blue-light wavelength (450 nm) vs red-light control (660 nm) reduce Arabidopsis seedling hypocotyl elongation across 10–120 umol/m2/s photon irradiance over 5 days?';

export interface ExperimentDraft {
  readonly title: string;
  readonly domain: string;
  readonly hypothesis: string;
  readonly independentVar: string;
  readonly dependentVar: string;
  readonly controlCondition: string;
  readonly protocol: readonly string[];
  readonly columns: readonly DataColumn[];
  readonly xColumn: string;
  readonly yColumn: string;
  readonly groupColumn?: string;
  readonly sampleRows: readonly Readonly<Record<string, number | string>>[];
}

export type ParseExperimentDraftResult =
  | { readonly ok: true; readonly draft: ExperimentDraft }
  | { readonly ok: false; readonly error: string };

export interface ReviewFinding {
  readonly title: string;
  readonly category: 'confounder' | 'power' | 'statistics' | 'protocol' | 'interpretation';
  readonly severity: 'high' | 'medium' | 'info';
  readonly detail: string;
  readonly recommendation: string;
}

export interface ParsedMethodsReview {
  readonly resultsParagraph: string;
  readonly findings: readonly ReviewFinding[];
}

function extractJsonText(rawText: string): string | null {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]?.trim()) {
    return fenced[1].trim();
  }
  const firstBrace = rawText.indexOf('{');
  const firstBracket = rawText.indexOf('[');
  const start =
    firstBrace >= 0 && (firstBracket < 0 || firstBrace < firstBracket)
      ? firstBrace
      : firstBracket;
  if (start < 0) return null;
  const closeChar = rawText[start] === '{' ? '}' : ']';
  const end = rawText.lastIndexOf(closeChar);
  if (end <= start) return null;
  return rawText.slice(start, end + 1).trim();
}

function slugifyKey(raw: string, fallbackIdx: number): string {
  const key = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return key || `col_${fallbackIdx + 1}`;
}

/**
 * Parses and validates an AI-generated structured Experiment JSON object.
 */
export function parseExperimentDraft(rawText: string): ParseExperimentDraftResult {
  const jsonText = extractJsonText(rawText);
  if (!jsonText) {
    return {
      ok: false,
      error: 'No JSON experiment definition found in the AI response.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      ok: false,
      error: 'AI response contained malformed JSON that could not be parsed.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Expected a structured JSON object defining the experiment.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const hypothesis = typeof obj.hypothesis === 'string' ? obj.hypothesis.trim() : '';
  if (!title || !hypothesis) {
    return {
      ok: false,
      error: 'Experiment JSON must include non-empty "title" and "hypothesis" fields.',
    };
  }

  const domain =
    typeof obj.domain === 'string' && obj.domain.trim()
      ? obj.domain.trim()
      : 'General Science';
  const independentVar =
    typeof obj.independentVar === 'string' && obj.independentVar.trim()
      ? obj.independentVar.trim()
      : typeof obj.independent_var === 'string' && obj.independent_var.trim()
        ? obj.independent_var.trim()
        : 'Treatment Dose / Level';
  const dependentVar =
    typeof obj.dependentVar === 'string' && obj.dependentVar.trim()
      ? obj.dependentVar.trim()
      : typeof obj.dependent_var === 'string' && obj.dependent_var.trim()
        ? obj.dependent_var.trim()
        : 'Measured Response';
  const controlCondition =
    typeof obj.controlCondition === 'string' && obj.controlCondition.trim()
      ? obj.controlCondition.trim()
      : typeof obj.control_condition === 'string' && obj.control_condition.trim()
        ? obj.control_condition.trim()
        : 'Matched untreated control under constant ambient conditions';

  const rawProtocol = Array.isArray(obj.protocol)
    ? obj.protocol
    : Array.isArray(obj.protocolSteps)
      ? obj.protocolSteps
      : [];
  const protocol = rawProtocol
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object' && typeof (item as { text?: unknown }).text === 'string') {
        return ((item as { text: string }).text).trim();
      }
      return '';
    })
    .filter((step) => step.length > 0);

  if (protocol.length === 0) {
    return {
      ok: false,
      error: 'Experiment JSON must include at least one protocol step.',
    };
  }

  const rawColumns = Array.isArray(obj.columns)
    ? obj.columns
    : Array.isArray(obj.measurementColumns)
      ? obj.measurementColumns
      : [];

  const seenKeys = new Set<string>();
  const columns: DataColumn[] = [];
  rawColumns.forEach((col, idx) => {
    if (typeof col === 'string' && col.trim()) {
      const key = slugifyKey(col, idx);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        columns.push({ key, label: col.trim(), kind: idx === 2 ? 'category' : 'numeric' });
      }
      return;
    }
    if (!col || typeof col !== 'object' || Array.isArray(col)) return;
    const c = col as Record<string, unknown>;
    const label =
      typeof c.label === 'string' && c.label.trim()
        ? c.label.trim()
        : typeof c.name === 'string' && c.name.trim()
          ? c.name.trim()
          : '';
    const rawKey = typeof c.key === 'string' && c.key.trim() ? c.key.trim() : label;
    if (!label && !rawKey) return;
    let key = slugifyKey(rawKey, idx);
    let suffix = 2;
    while (seenKeys.has(key)) {
      key = `${slugifyKey(rawKey, idx)}_${suffix}`;
      suffix += 1;
    }
    seenKeys.add(key);
    const kind: 'numeric' | 'category' =
      c.kind === 'category' || c.type === 'category' || c.type === 'string'
        ? 'category'
        : 'numeric';
    const unit = typeof c.unit === 'string' && c.unit.trim() ? c.unit.trim() : undefined;
    columns.push({ key, label: label || key, unit, kind });
  });

  if (columns.length < 2) {
    columns.length = 0;
    columns.push(
      { key: 'independent_x', label: independentVar.slice(0, 28), kind: 'numeric' },
      { key: 'dependent_y', label: dependentVar.slice(0, 28), kind: 'numeric' },
      { key: 'group', label: 'Condition', kind: 'category' },
    );
  }

  const numericCols = columns.filter((c) => c.kind === 'numeric');
  const categoryCols = columns.filter((c) => c.kind === 'category');

  if (numericCols.length === 0) {
    columns[0] = { ...columns[0], kind: 'numeric' };
    numericCols.push(columns[0]);
  }

  const xColumn =
    typeof obj.xColumn === 'string' && numericCols.some((c) => c.key === obj.xColumn)
      ? obj.xColumn
      : numericCols[0].key;
  const yColumn =
    typeof obj.yColumn === 'string' && numericCols.some((c) => c.key === obj.yColumn)
      ? obj.yColumn
      : (numericCols[1] ?? numericCols[0]).key;
  const groupColumn =
    typeof obj.groupColumn === 'string' && categoryCols.some((c) => c.key === obj.groupColumn)
      ? obj.groupColumn
      : categoryCols[0]?.key;

  const rawSampleRows = Array.isArray(obj.sampleRows)
    ? obj.sampleRows
    : Array.isArray(obj.rows)
      ? obj.rows
      : [];
  const sampleRows: Record<string, number | string>[] = [];
  for (const item of rawSampleRows) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rowObj = item as Record<string, unknown>;
    const normalized: Record<string, number | string> = {};
    for (const col of columns) {
      const val = rowObj[col.key];
      if (col.kind === 'numeric') {
        const num = typeof val === 'number' ? val : Number(val);
        normalized[col.key] = Number.isFinite(num) ? num : '';
      } else {
        normalized[col.key] = val !== undefined && val !== null ? String(val).trim() : '';
      }
    }
    sampleRows.push(normalized);
  }

  return {
    ok: true,
    draft: {
      title,
      domain,
      hypothesis,
      independentVar,
      dependentVar,
      controlCondition,
      protocol,
      columns,
      xColumn,
      yColumn,
      groupColumn,
      sampleRows,
    },
  };
}

/**
 * Converts a validated AI ExperimentDraft into a live workbench Experiment.
 */
export function buildExperimentFromDraft(draft: ExperimentDraft, code: string): Experiment {
  const now = new Date().toISOString().slice(0, 10);
  const stamp = Date.now();

  const rows: DataRow[] =
    draft.sampleRows.length > 0
      ? draft.sampleRows.map((values, idx) => ({
          id: `row-ai-${stamp}-${idx + 1}`,
          values: { ...values },
        }))
      : [0, 1, 2, 3].map((idx) => {
          const values: Record<string, number | string> = {};
          for (const col of draft.columns) {
            if (col.kind === 'category') {
              values[col.key] = idx < 2 ? 'Control' : 'Treatment';
            } else {
              values[col.key] = '';
            }
          }
          return { id: `row-ai-${stamp}-${idx + 1}`, values };
        });

  return {
    id: `exp-${stamp}-${Math.random().toString(36).slice(2, 6)}`,
    code,
    domain: draft.domain,
    title: draft.title,
    hypothesis: draft.hypothesis,
    independentVar: draft.independentVar,
    dependentVar: draft.dependentVar,
    controlCondition: draft.controlCondition,
    status: 'Planned',
    protocol: draft.protocol.map((text, idx) => ({
      id: `step-ai-${stamp}-${idx + 1}`,
      text,
      done: false,
    })),
    observations: '',
    findings: '',
    dataset: {
      columns: draft.columns.map((c) => ({ ...c })),
      xColumn: draft.xColumn,
      yColumn: draft.yColumn,
      groupColumn: draft.groupColumn,
      rows,
    },
    citationIds: [],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Builds messages for Mode 1: Research Question -> Structured Experiment & Protocol JSON.
 */
export function buildExperimentDesignMessages(
  questionText: string,
): readonly NimiLocalAppTextMessage[] {
  return [
    {
      role: 'system',
      text: [
        'You are OpenScience AI Lab Scientist & Protocol Designer.',
        'Transform the user research question or pilot study description into a rigorous, falsifiable experiment plan.',
        'Return ONLY a single fenced ```json code block matching this exact schema:',
        '{',
        '  "title": "Concise study title",',
        '  "domain": "Scientific discipline (e.g. Plant Biology, Biochemistry, Materials Physics)",',
        '  "hypothesis": "Clear, falsifiable directional hypothesis with measurable outcome",',
        '  "independentVar": "Manipulated independent variable(s) with units",',
        '  "dependentVar": "Measured dependent outcome variable with units",',
        '  "controlCondition": "Explicit negative/positive control baseline",',
        '  "protocol": ["Step 1 ...", "Step 2 ...", "Step 3 ...", "Step 4 ...", "Step 5 ..."],',
        '  "columns": [',
        '    { "key": "x_var", "label": "X Label", "unit": "unit", "kind": "numeric" },',
        '    { "key": "y_var", "label": "Y Label", "unit": "unit", "kind": "numeric" },',
        '    { "key": "group", "label": "Condition", "kind": "category" }',
        '  ],',
        '  "xColumn": "x_var",',
        '  "yColumn": "y_var",',
        '  "groupColumn": "group",',
        '  "sampleRows": []',
        '}',
        'Keep sampleRows empty ([]) unless the user explicitly supplied pilot measurements in their prompt so real observations are never fabricated.',
      ].join('\n'),
    },
    {
      role: 'user',
      text: `Design a structured scientific experiment and protocol for this research question:\n\n${questionText.trim()}`,
    },
  ];
}

/**
 * Builds messages for Mode 2: Statistical Findings & Methods Reviewer grounded in actual computed metrics.
 */
export function buildMethodsReviewMessages(
  experiment: Experiment,
  analysis: DatasetAnalysis,
  focusPrompt: string = '',
): readonly NimiLocalAppTextMessage[] {
  const snapshot = {
    code: experiment.code,
    title: experiment.title,
    domain: experiment.domain,
    status: experiment.status,
    hypothesis: experiment.hypothesis,
    independentVar: experiment.independentVar,
    dependentVar: experiment.dependentVar,
    controlCondition: experiment.controlCondition,
    protocolSteps: experiment.protocol.map((s) => ({ text: s.text, done: s.done })),
    observations: experiment.observations,
    findings: experiment.findings,
    rowCount: experiment.dataset.rows.length,
    xColumn: analysis.xColumn,
    yColumn: analysis.yColumn,
    groupColumn: analysis.groupColumn,
    xStats: analysis.xStats,
    yStats: analysis.yStats,
    regression: analysis.regression,
    groups: analysis.groups,
    welchTTest: analysis.welchTTest,
  };

  const userGoal = focusPrompt.trim()
    ? `Reviewer focus: ${focusPrompt.trim()}`
    : 'Critically evaluate statistical power/sample size, potential confounders, protocol controls, linearity assumptions, and draft a concise publication-ready Results paragraph grounded strictly in the computed numbers.';

  return [
    {
      role: 'system',
      text: [
        'You are OpenScience Statistical Findings & Methods Reviewer.',
        'Base every quantitative claim strictly on the computed statistics JSON provided below—never invent measurements or p-values.',
        'Return a single fenced ```json object with this exact shape:',
        '{',
        '  "resultsParagraph": "A crisp 3-5 sentence scientific Results paragraph citing exact n, mean +/- SD, r, R^2, slope, and Welch t-test t/df/p if present.",',
        '  "findings": [',
        '    {',
        '      "title": "Short issue or observation title",',
        '      "category": "confounder|power|statistics|protocol|interpretation",',
        '      "severity": "high|medium|info",',
        '      "detail": "Specific methodological or statistical critique tied to this experiment",',
        '      "recommendation": "Actionable improvement"',
        '    }',
        '  ]',
        '}',
      ].join('\n'),
    },
    {
      role: 'user',
      text: `${userGoal}\n\nActive Experiment & Computed Statistics JSON:\n${JSON.stringify(snapshot, null, 2)}`,
    },
  ];
}

export function parseMethodsReview(rawText: string): ParsedMethodsReview {
  const jsonText = extractJsonText(rawText);
  if (jsonText) {
    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const resultsParagraph =
          typeof parsed.resultsParagraph === 'string'
            ? parsed.resultsParagraph.trim()
            : '';
        const rawFindings = Array.isArray(parsed.findings) ? parsed.findings : [];
        const validCats = new Set([
          'confounder',
          'power',
          'statistics',
          'protocol',
          'interpretation',
        ]);
        const validSevs = new Set(['high', 'medium', 'info']);
        const findings: ReviewFinding[] = [];
        for (const item of rawFindings) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
          const obj = item as Record<string, unknown>;
          const title = typeof obj.title === 'string' ? obj.title.trim() : '';
          const detail = typeof obj.detail === 'string' ? obj.detail.trim() : '';
          if (!title || !detail) continue;
          const rawCat =
            typeof obj.category === 'string' ? obj.category.trim().toLowerCase() : 'statistics';
          const rawSev =
            typeof obj.severity === 'string' ? obj.severity.trim().toLowerCase() : 'info';
          findings.push({
            title,
            category: (validCats.has(rawCat) ? rawCat : 'statistics') as ReviewFinding['category'],
            severity: (validSevs.has(rawSev) ? rawSev : 'info') as ReviewFinding['severity'],
            detail,
            recommendation:
              typeof obj.recommendation === 'string'
                ? obj.recommendation.trim()
                : typeof obj.action === 'string'
                  ? obj.action.trim()
                  : '',
          });
        }
        if (resultsParagraph || findings.length > 0) {
          return { resultsParagraph, findings };
        }
      }
    } catch {
      // Fall back to narrative prose below
    }
  }

  return {
    resultsParagraph: rawText.replace(/```(?:json)?[\s\S]*?```/gi, '').trim() || rawText.trim(),
    findings: [],
  };
}
