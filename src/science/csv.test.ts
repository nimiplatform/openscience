import { describe, expect, it } from 'vitest';
import { exportDatasetToCsv, parseCsvToDataset } from './csv';
import { SEEDED_EXPERIMENTS } from './seed';

describe('OpenScience CSV parser & exporter (src/science/csv.ts)', () => {
  it('parses RFC-4180 CSV with quoted commas, units in headers, and auto column typing', () => {
    const csv = [
      'Concentration (mM),Fluorescence (RFU),Cohort',
      '0.5,12.4,"Control, Buffer"',
      '2.0,34.8,"Control, Buffer"',
      '0.5,24.1,"Drug ""Alpha"""',
      '2.0,58.6,"Drug ""Alpha"""',
    ].join('\r\n');

    const ds = parseCsvToDataset(csv);
    expect(ds.columns).toHaveLength(3);
    expect(ds.columns[0]).toEqual({
      key: 'concentration',
      label: 'Concentration',
      unit: 'mM',
      kind: 'numeric',
    });
    expect(ds.columns[1].unit).toBe('RFU');
    expect(ds.columns[2].kind).toBe('category');
    expect(ds.xColumn).toBe('concentration');
    expect(ds.yColumn).toBe('fluorescence');
    expect(ds.groupColumn).toBe('cohort');
    expect(ds.rows).toHaveLength(4);
    expect(ds.rows[0].values.cohort).toBe('Control, Buffer');
    expect(ds.rows[2].values.cohort).toBe('Drug "Alpha"');
    expect(ds.rows[3].values.fluorescence).toBe(58.6);
  });

  it('round-trips seeded experiment dataset through exportDatasetToCsv -> parseCsvToDataset', () => {
    const original = SEEDED_EXPERIMENTS[0].dataset;
    const csv = exportDatasetToCsv(original);
    expect(csv).toContain('Substrate [S] (mM),Initial Velocity v0 (umol/min),Condition,Replicate');

    const reparsed = parseCsvToDataset(csv);
    expect(reparsed.rows).toHaveLength(original.rows.length);
    expect(reparsed.columns).toHaveLength(original.columns.length);
  });

  it('rejects empty, header-only, or non-numeric CSV payloads with clear errors', () => {
    expect(() => parseCsvToDataset('OnlyHeader,Col2')).toThrow(/at least one data row/i);
    expect(() => parseCsvToDataset('SingleCol\n1\n2')).toThrow(/at least two columns/i);
    expect(() => parseCsvToDataset('Name,Group\nAlpha,A\nBeta,B')).toThrow(/numeric/i);
  });
});
