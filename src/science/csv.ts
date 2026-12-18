import type { DataColumn, DataRow, ExperimentDataset } from './types';

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== '')) {
    rows.push(row);
  }

  return rows;
}

function slugifyHeader(header: string, index: number): string {
  const base = header
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || `col_${index + 1}`;
}

function extractUnit(header: string): { label: string; unit?: string } {
  const match = header.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (!match) return { label: header.trim() };
  return {
    label: match[1].trim() || header.trim(),
    unit: match[2].trim(),
  };
}

export function parseCsvToDataset(csvText: string): ExperimentDataset {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }

  const headers = rows[0];
  if (headers.length < 2) {
    throw new Error('CSV must contain at least two columns.');
  }

  const dataRowsRaw = rows.slice(1);
  const usedKeys = new Set<string>();
  const columns: DataColumn[] = headers.map((rawHeader, idx) => {
    const { label, unit } = extractUnit(rawHeader || `Column ${idx + 1}`);
    let key = slugifyHeader(rawHeader, idx);
    let suffix = 2;
    while (usedKeys.has(key)) {
      key = `${slugifyHeader(rawHeader, idx)}_${suffix}`;
      suffix += 1;
    }
    usedKeys.add(key);

    let nonEmptyCount = 0;
    let numericCount = 0;
    for (const r of dataRowsRaw) {
      const cell = (r[idx] ?? '').trim();
      if (cell === '') continue;
      nonEmptyCount += 1;
      if (Number.isFinite(Number(cell))) {
        numericCount += 1;
      }
    }
    const kind: 'numeric' | 'category' =
      nonEmptyCount > 0 && numericCount === nonEmptyCount ? 'numeric' : 'category';

    return { key, label, unit, kind };
  });

  const numericCols = columns.filter((c) => c.kind === 'numeric');
  const categoryCols = columns.filter((c) => c.kind === 'category');

  if (numericCols.length === 0) {
    throw new Error('CSV must include at least one numeric measurement column.');
  }

  const xColumn = numericCols[0].key;
  const yColumn = (numericCols[1] ?? numericCols[0]).key;
  const groupColumn = categoryCols[0]?.key;

  const dataRows: DataRow[] = dataRowsRaw.map((rawRow, rowIdx) => {
    const values: Record<string, number | string> = {};
    columns.forEach((col, colIdx) => {
      const cell = (rawRow[colIdx] ?? '').trim();
      if (col.kind === 'numeric') {
        const parsed = Number(cell);
        values[col.key] = cell !== '' && Number.isFinite(parsed) ? parsed : '';
      } else {
        values[col.key] = cell;
      }
    });
    return {
      id: `row-csv-${Date.now()}-${rowIdx + 1}`,
      values,
    };
  });

  return {
    columns,
    xColumn,
    yColumn,
    groupColumn,
    rows: dataRows,
  };
}

function escapeCsvCell(value: number | string | undefined): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportDatasetToCsv(dataset: ExperimentDataset): string {
  const headerLine = dataset.columns
    .map((c) => escapeCsvCell(c.unit ? `${c.label} (${c.unit})` : c.label))
    .join(',');
  const lines = dataset.rows.map((row) =>
    dataset.columns.map((c) => escapeCsvCell(row.values[c.key])).join(','),
  );
  return [headerLine, ...lines].join('\n');
}
