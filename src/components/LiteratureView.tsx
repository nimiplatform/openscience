import { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  Link2,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  exportCitationsToBibtex,
  formatCitationApa,
  parseBibtex,
} from '@/science/bibtex';
import type { BibtexEntryType, Citation, Experiment } from '@/science/types';

interface LiteratureViewProps {
  readonly citations: readonly Citation[];
  readonly activeExperiment: Experiment;
  readonly onAddCitations: (incoming: readonly Citation[]) => void;
  readonly onUpdateCitation: (updated: Citation) => void;
  readonly onDeleteCitation: (id: string) => void;
  readonly onToggleCitationLink: (citationId: string) => void;
}

export function LiteratureView({
  citations,
  activeExperiment,
  onAddCitations,
  onUpdateCitation,
  onDeleteCitation,
  onToggleCitationLink,
}: LiteratureViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [showBibImport, setShowBibImport] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [bibInput, setBibInput] = useState('');
  const [bibError, setBibError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [newKey, setNewKey] = useState('');
  const [newType, setNewType] = useState<BibtexEntryType>('article');
  const [newTitle, setNewTitle] = useState('');
  const [newAuthors, setNewAuthors] = useState('');
  const [newJournal, setNewJournal] = useState('');
  const [newYear, setNewYear] = useState(String(new Date().getFullYear()));
  const [newDoi, setNewDoi] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newAbstract, setNewAbstract] = useState('');

  const allTags = Array.from(
    new Set(citations.flatMap((c) => c.tags)),
  ).sort((a, b) => a.localeCompare(b));

  const filtered = citations.filter((cit) => {
    if (selectedTag !== 'All' && !cit.tags.includes(selectedTag)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${cit.bibtexKey} ${cit.title} ${cit.authors} ${cit.journal} ${cit.doi ?? ''} ${cit.abstract} ${cit.notes} ${cit.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const handleImportBib = () => {
    const parsed = parseBibtex(bibInput);
    if (parsed.length === 0) {
      setBibError('No valid BibTeX entries (e.g. @article{key, title={...}}) found.');
      return;
    }
    onAddCitations(parsed);
    setBibInput('');
    setBibError(null);
    setShowBibImport(false);
  };

  const handleBibFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseBibtex(text);
      if (parsed.length === 0) {
        setBibError('The uploaded .bib file did not contain parseable BibTeX entries.');
        return;
      }
      onAddCitations(parsed);
      setBibError(null);
      setShowBibImport(false);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportBib = () => {
    const content = exportCitationsToBibtex(filtered.length > 0 ? filtered : citations);
    const blob = new Blob([content], { type: 'application/x-bibtex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'openscience-references.bib';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newAuthors.trim()) return;
    const yearNum = Number.parseInt(newYear, 10) || new Date().getFullYear();
    const firstSurname = newAuthors.split(',')[0].trim().toLowerCase().replace(/[^a-z0-9]/g, '') || 'ref';
    const bibtexKey = newKey.trim() || `${firstSurname}${yearNum}`;
    const citation: Citation = {
      id: `cit-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      bibtexKey,
      entryType: newType,
      title: newTitle.trim(),
      authors: newAuthors.trim(),
      journal: newJournal.trim() || 'Preprint',
      year: yearNum,
      doi: newDoi.trim() || undefined,
      abstract: newAbstract.trim(),
      notes: '',
      tags: newTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
    onAddCitations([citation]);
    setNewKey('');
    setNewTitle('');
    setNewAuthors('');
    setNewJournal('');
    setNewDoi('');
    setNewTags('');
    setNewAbstract('');
    setShowAddForm(false);
  };

  const handleCopyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="sci-card rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: 'var(--sci-dim)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, author, DOI, BibTeX key, notes..."
              className="sci-input w-72 rounded-lg py-1.5 pr-3 pl-8 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddForm((v) => !v);
                setShowBibImport(false);
              }}
              className="sci-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Reference
            </button>
            <button
              type="button"
              onClick={() => {
                setShowBibImport((v) => !v);
                setShowAddForm(false);
              }}
              className="sci-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
            >
              <Upload className="h-3.5 w-3.5" />
              Import .bib
            </button>
            <button
              type="button"
              onClick={handleExportBib}
              className="sci-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" />
              Export .bib
            </button>
          </div>
        </div>

        {/* Tag Filter Chips */}
        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setSelectedTag('All')}
              className="rounded-full px-2.5 py-0.5 font-semibold"
              style={{
                backgroundColor:
                  selectedTag === 'All' ? 'var(--sci-accent)' : 'var(--sci-subtle)',
                color: selectedTag === 'All' ? '#ffffff' : 'var(--sci-muted)',
              }}
            >
              All ({citations.length})
            </button>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className="rounded-full px-2.5 py-0.5 font-medium"
                style={{
                  backgroundColor:
                    selectedTag === tag ? 'var(--sci-accent)' : 'var(--sci-subtle)',
                  color: selectedTag === tag ? '#ffffff' : 'var(--sci-muted)',
                }}
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* BibTeX Import Panel */}
      {showBibImport && (
        <div className="sci-card rounded-xl p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-semibold" style={{ color: 'var(--sci-fg)' }}>
                Import BibTeX (.bib) Entries
              </h4>
              <p className="text-[11px]" style={{ color: 'var(--sci-muted)' }}>
                Paste one or more <code>@article</code>, <code>@inproceedings</code>, or{' '}
                <code>@book</code> BibTeX blocks, or upload a <code>.bib</code> file.
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".bib,.txt,text/plain"
                onChange={handleBibFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="sci-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
              >
                <Upload className="h-3.5 w-3.5" />
                Choose .bib File
              </button>
            </div>
          </div>

          {bibError && (
            <div className="sci-pill-rose flex items-center gap-2 rounded-lg px-3 py-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{bibError}</span>
            </div>
          )}

          <textarea
            rows={6}
            value={bibInput}
            onChange={(e) => setBibInput(e.target.value)}
            placeholder={`@article{smith2026catalyst,\n  author = {Smith, Elena and Patel, Raj},\n  title = {Low-temperature CO2 Electroreduction},\n  journal = {Nature Catalysis},\n  year = {2026},\n  doi = {10.1038/s41929-026-00001-x}\n}`}
            className="sci-input sci-mono w-full rounded-lg p-3 text-xs"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowBibImport(false);
                setBibError(null);
              }}
              className="sci-btn-secondary rounded-lg px-3 py-1.5 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImportBib}
              className="sci-btn-primary rounded-lg px-4 py-1.5 text-xs font-semibold"
            >
              Parse &amp; Add BibTeX
            </button>
          </div>
        </div>
      )}

      {/* Manual Add Citation Form */}
      {showAddForm && (
        <form onSubmit={handleCreateManual} className="sci-card rounded-xl p-4 space-y-3 text-xs">
          <div className="font-semibold" style={{ color: 'var(--sci-fg)' }}>
            Add Literature Reference
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="block space-y-1 md:col-span-2">
              <span style={{ color: 'var(--sci-muted)' }}>Title *</span>
              <input
                required
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="sci-input w-full rounded-lg px-3 py-1.5"
              />
            </label>
            <label className="block space-y-1">
              <span style={{ color: 'var(--sci-muted)' }}>BibTeX Key</span>
              <input
                type="text"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="auto-generated if blank"
                className="sci-input sci-mono w-full rounded-lg px-3 py-1.5"
              />
            </label>
          </div>
          <div className="grid gap-3 md:grid-cols-4">
            <label className="block space-y-1 md:col-span-2">
              <span style={{ color: 'var(--sci-muted)' }}>Authors *</span>
              <input
                required
                type="text"
                value={newAuthors}
                onChange={(e) => setNewAuthors(e.target.value)}
                placeholder="Last, First and Second, Author"
                className="sci-input w-full rounded-lg px-3 py-1.5"
              />
            </label>
            <label className="block space-y-1">
              <span style={{ color: 'var(--sci-muted)' }}>Journal / Venue</span>
              <input
                type="text"
                value={newJournal}
                onChange={(e) => setNewJournal(e.target.value)}
                className="sci-input w-full rounded-lg px-3 py-1.5"
              />
            </label>
            <label className="block space-y-1">
              <span style={{ color: 'var(--sci-muted)' }}>Year / Type</span>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  value={newYear}
                  onChange={(e) => setNewYear(e.target.value)}
                  className="sci-input sci-mono w-20 rounded-lg px-2 py-1.5"
                />
                <select
                  aria-label="BibTeX entry type"
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as BibtexEntryType)}
                  className="sci-input flex-1 rounded-lg px-2 py-1.5"
                >
                  <option value="article">article</option>
                  <option value="inproceedings">inproceedings</option>
                  <option value="book">book</option>
                  <option value="misc">misc</option>
                  <option value="phdthesis">phdthesis</option>
                </select>
              </div>
            </label>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block space-y-1">
              <span style={{ color: 'var(--sci-muted)' }}>DOI</span>
              <input
                type="text"
                value={newDoi}
                onChange={(e) => setNewDoi(e.target.value)}
                placeholder="10.1038/..."
                className="sci-input sci-mono w-full rounded-lg px-3 py-1.5"
              />
            </label>
            <label className="block space-y-1">
              <span style={{ color: 'var(--sci-muted)' }}>Tags (comma-separated)</span>
              <input
                type="text"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder="catalysis, spectroscopy, review"
                className="sci-input w-full rounded-lg px-3 py-1.5"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span style={{ color: 'var(--sci-muted)' }}>Abstract</span>
            <textarea
              rows={2}
              value={newAbstract}
              onChange={(e) => setNewAbstract(e.target.value)}
              className="sci-input w-full rounded-lg p-2.5"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="sci-btn-secondary rounded-lg px-3 py-1.5 font-medium"
            >
              Cancel
            </button>
            <button type="submit" className="sci-btn-primary rounded-lg px-4 py-1.5 font-semibold">
              Save Reference
            </button>
          </div>
        </form>
      )}

      {/* Citation Cards List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="sci-card rounded-xl p-8 text-center text-xs" style={{ color: 'var(--sci-muted)' }}>
            No references match the current search or tag filter.
          </div>
        ) : (
          filtered.map((cit) => {
            const linked = activeExperiment.citationIds.includes(cit.id);
            const bibBlock = exportCitationsToBibtex([cit]);
            const apaLine = formatCitationApa(cit);

            return (
              <div key={cit.id} className="sci-card rounded-xl p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="sci-mono sci-pill-teal rounded px-2 py-0.5 text-[10.5px] font-semibold">
                        @{cit.bibtexKey}
                      </span>
                      <span className="sci-mono text-[11px]" style={{ color: 'var(--sci-muted)' }}>
                        {cit.entryType} · {cit.year}
                      </span>
                      {cit.doi && (
                        <span className="sci-mono text-[10.5px]" style={{ color: 'var(--sci-dim)' }}>
                          DOI: {cit.doi}
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold leading-snug" style={{ color: 'var(--sci-fg)' }}>
                      {cit.title}
                    </h4>
                    <div style={{ color: 'var(--sci-muted)' }}>
                      {cit.authors} — <span className="italic">{cit.journal}</span>
                      {cit.volume ? `, Vol. ${cit.volume}` : ''}
                      {cit.pages ? `, pp. ${cit.pages}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleCitationLink(cit.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                        linked ? 'sci-pill-teal' : 'sci-btn-secondary'
                      }`}
                    >
                      <Link2 className="h-3 w-3" />
                      {linked ? `Linked to ${activeExperiment.code}` : `Link to ${activeExperiment.code}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyText(`bib-${cit.id}`, bibBlock)}
                      className="sci-btn-secondary inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium"
                    >
                      {copiedKey === `bib-${cit.id}` ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      BibTeX
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyText(`apa-${cit.id}`, apaLine)}
                      className="sci-btn-secondary inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium"
                    >
                      {copiedKey === `apa-${cit.id}` ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <BookOpen className="h-3 w-3" />
                      )}
                      APA
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCitation(cit.id)}
                      aria-label={`Delete citation ${cit.bibtexKey}`}
                      className="sci-btn-secondary rounded-lg p-1.5 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {cit.abstract && (
                  <p className="leading-relaxed" style={{ color: 'var(--sci-muted)' }}>
                    {cit.abstract}
                  </p>
                )}

                <div className="grid gap-2.5 pt-1 md:grid-cols-3">
                  <label className="block space-y-1 md:col-span-2">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--sci-dim)' }}>
                      Researcher Notes
                    </span>
                    <input
                      type="text"
                      value={cit.notes}
                      onChange={(e) => onUpdateCitation({ ...cit, notes: e.target.value })}
                      placeholder="Add reading notes, key equations, or replication caveats..."
                      className="sci-input w-full rounded-md px-2.5 py-1 text-xs"
                    />
                  </label>
                  <div className="flex flex-wrap items-end gap-1.5">
                    {cit.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                        style={{
                          backgroundColor: 'var(--sci-subtle)',
                          color: 'var(--sci-muted)',
                        }}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
