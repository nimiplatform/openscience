import { describe, expect, it } from 'vitest';
import {
  exportCitationsToBibtex,
  formatCitationApa,
  parseBibtex,
} from './bibtex';
import { SEEDED_CITATIONS } from './seed';

describe('OpenScience BibTeX parser & exporter (src/science/bibtex.ts)', () => {
  it('parses multi-entry BibTeX with nested braces, quotes, bare numbers, and comments', () => {
    const sample = `
      @comment{Ignored block}
      @article{curie1898polonium,
        author = {Curie, Pierre and Curie, Marie},
        title = {{Sur une substance nouvelle radio-active}},
        journal = "Comptes Rendus",
        year = 1898,
        volume = {127},
        pages = {175--178},
        doi = {10.1000/curie1898},
        keywords = {radiochemistry, polonium},
        note = {Classic discovery paper}
      }

      @inproceedings{vaswani2017attention,
        author = {Vaswani, Ashish and Shazeer, Noam},
        title = {Attention Is All You Need},
        booktitle = {NeurIPS},
        year = {2017}
      }
    `;

    const parsed = parseBibtex(sample);
    expect(parsed).toHaveLength(2);

    expect(parsed[0].bibtexKey).toBe('curie1898polonium');
    expect(parsed[0].entryType).toBe('article');
    expect(parsed[0].title).toBe('Sur une substance nouvelle radio-active');
    expect(parsed[0].journal).toBe('Comptes Rendus');
    expect(parsed[0].year).toBe(1898);
    expect(parsed[0].doi).toBe('10.1000/curie1898');
    expect(parsed[0].tags).toEqual(['radiochemistry', 'polonium']);
    expect(parsed[0].notes).toBe('Classic discovery paper');

    expect(parsed[1].entryType).toBe('inproceedings');
    expect(parsed[1].journal).toBe('NeurIPS');
    expect(parsed[1].year).toBe(2017);
  });

  it('round-trips seeded citations cleanly via exportCitationsToBibtex -> parseBibtex', () => {
    const exported = exportCitationsToBibtex(SEEDED_CITATIONS);
    expect(exported).toContain('@article{michaelis1913kinetik,');
    expect(exported).toContain('doi = {10.1038/nphoton.2014.134}');

    const reparsed = parseBibtex(exported);
    expect(reparsed).toHaveLength(SEEDED_CITATIONS.length);
    for (let i = 0; i < SEEDED_CITATIONS.length; i += 1) {
      expect(reparsed[i].bibtexKey).toBe(SEEDED_CITATIONS[i].bibtexKey);
      expect(reparsed[i].title).toBe(SEEDED_CITATIONS[i].title);
      expect(reparsed[i].authors).toBe(SEEDED_CITATIONS[i].authors);
      expect(reparsed[i].year).toBe(SEEDED_CITATIONS[i].year);
      expect(reparsed[i].doi).toBe(SEEDED_CITATIONS[i].doi);
      expect(reparsed[i].tags).toEqual(SEEDED_CITATIONS[i].tags);
    }
  });

  it('formats APA reference strings with DOI URL normalization', () => {
    const apa = formatCitationApa(SEEDED_CITATIONS[0]);
    expect(apa).toContain('Michaelis, Leonor and Menten, Maud Leonora (1913).');
    expect(apa).toContain('Biochemische Zeitschrift, 49, 333--369.');
    expect(apa).toContain('https://doi.org/10.1021/bi201284u');
  });
});
