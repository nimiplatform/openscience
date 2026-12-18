import { describe, expect, it } from 'vitest';
import { SEEDED_EXPERIMENTS } from '@/science/seed';
import { analyzeExperimentDataset } from '@/science/stats';
import {
  buildExperimentDesignMessages,
  buildExperimentFromDraft,
  buildMethodsReviewMessages,
  parseExperimentDraft,
  parseMethodsReview,
  SAMPLE_RESEARCH_QUESTION,
} from './nimi-scientist';

describe('OpenScience AI Lab Scientist prompts & JSON parsers (src/lib/nimi-scientist.ts)', () => {
  it('parses fenced JSON experiment drafts and builds valid live Experiment records', () => {
    const aiResponse = [
      'Here is your structured experimental protocol:',
      '```json',
      JSON.stringify({
        title: 'Blue-Light Photomorphogenesis in Arabidopsis',
        domain: 'Plant Biology',
        hypothesis:
          'Exposure to 450 nm blue light reduces seedling hypocotyl length linearly with irradiance relative to 660 nm red-light controls.',
        independentVar: 'Photon Irradiance (umol/m2/s) & Wavelength',
        dependentVar: 'Hypocotyl Length (mm)',
        controlCondition: 'Matched 660 nm red-light chamber at 22 C',
        protocol: [
          'Surface-sterilize Col-0 seeds and stratify at 4 C for 48 hours.',
          'Expose triplicate plates to 10, 40, 80, and 120 umol/m2/s blue or red LEDs.',
          'Image seedlings at 120 hours and measure hypocotyl length in ImageJ.',
        ],
        columns: [
          { key: 'irradiance', label: 'Irradiance', unit: 'umol/m2/s', kind: 'numeric' },
          { key: 'hypocotyl_mm', label: 'Hypocotyl Length', unit: 'mm', kind: 'numeric' },
          { key: 'light_arm', label: 'Wavelength', kind: 'category' },
        ],
        xColumn: 'irradiance',
        yColumn: 'hypocotyl_mm',
        groupColumn: 'light_arm',
      }),
      '```',
    ].join('\n');

    const parsed = parseExperimentDraft(aiResponse);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.draft.title).toBe('Blue-Light Photomorphogenesis in Arabidopsis');
    expect(parsed.draft.protocol).toHaveLength(3);
    expect(parsed.draft.columns).toHaveLength(3);
    expect(parsed.draft.groupColumn).toBe('light_arm');

    const exp = buildExperimentFromDraft(parsed.draft, 'EXP-004');
    expect(exp.code).toBe('EXP-004');
    expect(exp.status).toBe('Planned');
    expect(exp.protocol).toHaveLength(3);
    expect(exp.protocol.every((s) => s.done === false)).toBe(true);
    expect(exp.dataset.rows.length).toBeGreaterThanOrEqual(4);
  });

  it('rejects malformed JSON or incomplete drafts missing title, hypothesis, or protocol', () => {
    expect(parseExperimentDraft('No json here at all').ok).toBe(false);
    expect(parseExperimentDraft('```json\n{broken json}\n```').ok).toBe(false);
    expect(parseExperimentDraft('{"title":"Only title"}').ok).toBe(false);
    expect(
      parseExperimentDraft('{"title":"Study","hypothesis":"Prediction","protocol":[]}').ok,
    ).toBe(false);
  });

  it('grounds Methods Review messages in actual computed stats and parses structured review JSON', () => {
    const exp = SEEDED_EXPERIMENTS[1];
    const analysis = analyzeExperimentDataset(exp.dataset);
    const messages = buildMethodsReviewMessages(exp, analysis, 'Focus on thermal confounders');

    expect(messages).toHaveLength(2);
    expect(messages[1].text).toContain('EXP-002');
    expect(messages[1].text).toContain('"welchTTest"');
    expect(messages[1].text).toContain('Focus on thermal confounders');

    const designMsgs = buildExperimentDesignMessages(SAMPLE_RESEARCH_QUESTION);
    expect(designMsgs[1].text).toContain('Arabidopsis');

    const reviewResponse = [
      '```json',
      JSON.stringify({
        resultsParagraph:
          '2D-passivated MAPbI3 cells retained significantly higher PCE than unpassivated controls across 25–85 C.',
        findings: [
          {
            title: 'Single replicate per temperature point',
            category: 'power',
            severity: 'high',
            detail: 'Each temperature contains n=1 device per cohort, limiting variance estimation.',
            recommendation: 'Add at least 3 independent cells per annealing temperature.',
          },
        ],
      }),
      '```',
    ].join('\n');

    const parsed = parseMethodsReview(reviewResponse);
    expect(parsed.resultsParagraph).toContain('2D-passivated MAPbI3');
    expect(parsed.findings).toHaveLength(1);
    expect(parsed.findings[0].category).toBe('power');
    expect(parsed.findings[0].severity).toBe('high');
  });
});
