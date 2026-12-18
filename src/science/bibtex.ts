import type { BibtexEntryType, Citation } from './types';

const VALID_ENTRY_TYPES = new Set<BibtexEntryType>([
  'article',
  'inproceedings',
  'book',
  'misc',
  'phdthesis',
]);

function normalizeEntryType(raw: string): BibtexEntryType {
  const lower = raw.trim().toLowerCase();
  if (VALID_ENTRY_TYPES.has(lower as BibtexEntryType)) {
    return lower as BibtexEntryType;
  }
  if (lower === 'proceedings' || lower === 'conference') return 'inproceedings';
  if (lower === 'inbook' || lower === 'incollection') return 'book';
  return 'misc';
}

function cleanBibtexValue(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^\{|\}$/g, '')
    .trim();
}

function parseEntryFields(body: string): Record<string, string> {
  const fields: Record<string, string> = {};
  let i = 0;
  const len = body.length;

  while (i < len) {
    while (i < len && /[\s,]/.test(body[i])) i += 1;
    if (i >= len) break;

    const nameStart = i;
    while (i < len && /[a-zA-Z0-9_-]/.test(body[i])) i += 1;
    const fieldName = body.slice(nameStart, i).trim().toLowerCase();
    if (!fieldName) {
      i += 1;
      continue;
    }

    while (i < len && /\s/.test(body[i])) i += 1;
    if (body[i] !== '=') {
      while (i < len && body[i] !== ',') i += 1;
      continue;
    }
    i += 1; // skip '='
    while (i < len && /\s/.test(body[i])) i += 1;

    let value = '';
    if (body[i] === '{') {
      let depth = 1;
      i += 1;
      const start = i;
      while (i < len && depth > 0) {
        if (body[i] === '{') depth += 1;
        else if (body[i] === '}') depth -= 1;
        if (depth > 0) i += 1;
      }
      value = body.slice(start, i);
      if (body[i] === '}') i += 1;
    } else if (body[i] === '"') {
      i += 1;
      const start = i;
      while (i < len) {
        if (body[i] === '"' && body[i - 1] !== '\\') break;
        i += 1;
      }
      value = body.slice(start, i).replace(/\\"/g, '"');
      if (body[i] === '"') i += 1;
    } else {
      const start = i;
      while (i < len && body[i] !== ',' && body[i] !== '\n' && body[i] !== '\r') {
        i += 1;
      }
      value = body.slice(start, i);
    }

    fields[fieldName] = cleanBibtexValue(value);
  }

  return fields;
}

/**
 * Parses standard BibTeX (.bib) entries with nested braces, quoted values, and bare integers.
 */
export function parseBibtex(bibText: string): Citation[] {
  const citations: Citation[] = [];
  const text = bibText.replace(/\r\n/g, '\n');
  let i = 0;
  const len = text.length;

  while (i < len) {
    const atIdx = text.indexOf('@', i);
    if (atIdx === -1) break;
    i = atIdx + 1;

    const typeStart = i;
    while (i < len && /[a-zA-Z]/.test(text[i])) i += 1;
    const rawType = text.slice(typeStart, i).trim().toLowerCase();
    while (i < len && /\s/.test(text[i])) i += 1;

    if (!rawType || rawType === 'comment' || rawType === 'preamble' || rawType === 'string') {
      continue;
    }
    if (text[i] !== '{' && text[i] !== '(') continue;

    const openChar = text[i];
    const closeChar = openChar === '{' ? '}' : ')';
    let depth = 1;
    i += 1;
    const blockStart = i;

    while (i < len && depth > 0) {
      if (text[i] === openChar) depth += 1;
      else if (text[i] === closeChar) depth -= 1;
      if (depth > 0) i += 1;
    }

    const blockContent = text.slice(blockStart, i);
    if (text[i] === closeChar) i += 1;

    const commaIdx = blockContent.indexOf(',');
    if (commaIdx === -1) continue;

    const bibtexKey = blockContent.slice(0, commaIdx).trim();
    const fieldsBody = blockContent.slice(commaIdx + 1);
    const fields = parseEntryFields(fieldsBody);

    const title = fields.title ?? '';
    if (!title && !bibtexKey) continue;

    const parsedYear = Number.parseInt(fields.year ?? '', 10);
    const year = Number.isFinite(parsedYear) && parsedYear > 1500 ? parsedYear : new Date().getFullYear();

    const rawTags = fields.keywords ?? fields.tags ?? '';
    const tags = rawTags
      .split(/[;,]/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    citations.push({
      id: `cit-${bibtexKey.toLowerCase().replace(/[^a-z0-9_-]/g, '-') || citations.length + 1}`,
      bibtexKey: bibtexKey || `ref${citations.length + 1}`,
      entryType: normalizeEntryType(rawType),
      title: title || bibtexKey,
      authors: fields.author || 'Unknown Author',
      journal: fields.journal || fields.booktitle || fields.publisher || 'Preprint',
      year,
      volume: fields.volume || undefined,
      pages: fields.pages || undefined,
      doi: fields.doi || undefined,
      url: fields.url || undefined,
      abstract: fields.abstract || '',
      notes: fields.note || fields.annote || '',
      tags,
    });
  }

  return citations;
}

function escapeBibtexField(value: string): string {
  return value.replace(/\r?\n/g, ' ').trim();
}

export function exportCitationsToBibtex(citations: readonly Citation[]): string {
  return citations
    .map((cit) => {
      const lines: string[] = [`@${cit.entryType}{${cit.bibtexKey},`];
      lines.push(`  author = {${escapeBibtexField(cit.authors)}},`);
      lines.push(`  title = {{${escapeBibtexField(cit.title)}}},`);
      if (cit.journal) {
        const journalKey = cit.entryType === 'inproceedings' ? 'booktitle' : 'journal';
        lines.push(`  ${journalKey} = {${escapeBibtexField(cit.journal)}},`);
      }
      lines.push(`  year = {${cit.year}},`);
      if (cit.volume) lines.push(`  volume = {${escapeBibtexField(cit.volume)}},`);
      if (cit.pages) lines.push(`  pages = {${escapeBibtexField(cit.pages)}},`);
      if (cit.doi) lines.push(`  doi = {${escapeBibtexField(cit.doi)}},`);
      if (cit.url) lines.push(`  url = {${escapeBibtexField(cit.url)}},`);
      if (cit.abstract) lines.push(`  abstract = {${escapeBibtexField(cit.abstract)}},`);
      if (cit.tags.length > 0) {
        lines.push(`  keywords = {${cit.tags.map((t) => escapeBibtexField(t)).join(', ')}},`);
      }
      if (cit.notes) lines.push(`  note = {${escapeBibtexField(cit.notes)}},`);
      // Remove trailing comma on last field
      const lastIdx = lines.length - 1;
      lines[lastIdx] = lines[lastIdx].replace(/,$/, '');
      lines.push('}');
      return lines.join('\n');
    })
    .join('\n\n');
}

export function formatCitationApa(cit: Citation): string {
  const parts: string[] = [];
  parts.push(`${cit.authors} (${cit.year}).`);
  parts.push(`${cit.title}.`);
  if (cit.journal) {
    const volPages = [cit.volume, cit.pages].filter(Boolean).join(', ');
    parts.push(volPages ? `${cit.journal}, ${volPages}.` : `${cit.journal}.`);
  }
  if (cit.doi) {
    parts.push(`https://doi.org/${cit.doi.replace(/^https?:\/\/doi\.org\//i, '')}`);
  }
  return parts.join(' ');
}
