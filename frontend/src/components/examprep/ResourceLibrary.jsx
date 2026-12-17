import React, { lazy, Suspense, useEffect, useState } from 'react';
import { BookOpen, FileText, RefreshCw, Search } from 'lucide-react';
import { fetchLibraryResources } from '../../utils/api';
import FormattedChatMessage from '../FormattedChatMessage';

const LibraryPdfReader = lazy(() => import('./LibraryPdfReader'));

export default function ResourceLibrary({ active, examId = 'gate_cs', examName = 'GATE CS/IT' }) {
  const [kind, setKind] = useState(() => new URLSearchParams(window.location.search).get('kind') === 'pyq' ? 'pyq' : 'notes');
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('subject') || '');
  const [subject, setSubject] = useState('');
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [openDocument, setOpenDocument] = useState(null);

  useEffect(() => {
    if (!active) return;
    let current = true;
    setLoading(true);
    setError(false);
    fetchLibraryResources(examId).then(result => {
      if (current) setResources(result.resources);
    }).catch(() => {
      if (current) setError(true);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [active, examId, revision]);

  const term = search.trim().toLowerCase();
  const category = resources.filter(item => item.kind === kind);
  const subjects = [...new Set(category.map(item => item.subject?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const matches = category.filter(item => (!subject || item.subject?.trim() === subject) &&
    (!term || [item.title, item.subject, item.description].some(value => value?.toLowerCase().includes(term))));

  return (
    <section aria-labelledby="library-heading" className="min-w-0 space-y-4">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="prep-page-title">
            <h2 id="library-heading">{examName} Study Library</h2>
            <p>Notes and previous-year question books.</p>
          </div>
          <button type="button" className="prep-secondary disabled:opacity-50" disabled={loading} onClick={() => { setSubject(''); setRevision(value => value + 1); }}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh library
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Library categories" className="inline-flex rounded-xl border border-sand-300 bg-cream-50 p-1">
            {[['notes', 'Notes', FileText], ['pyq', 'PYQ Books', BookOpen]].map(([value, label, Icon]) => (
              <button key={value} type="button" aria-pressed={kind === value} onClick={() => { setKind(value); setSubject(''); }}
                className={'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold ' + (kind === value ? 'bg-teal-800 text-white' : 'text-teal-800')}>
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
          <label className="relative w-full min-w-0 basis-full sm:w-auto sm:flex-1 sm:min-w-[14rem]">
            <span className="sr-only">Search library resources</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by title or subject" className="min-h-11 w-full rounded-lg border border-sand-300 bg-white pl-9 pr-3 text-sm" />
          </label>
          <select aria-label="Filter library by subject" value={subject} onChange={event => setSubject(event.target.value)} className="min-h-11 min-w-0 max-w-full rounded-lg border border-sand-300 bg-white px-2.5 text-sm">
            <option value="">All subjects</option>
            {subjects.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
      </div>
      <div className="divide-y divide-sand-300 border-y border-sand-300">
        {loading ? <p role="status" className="p-3 text-sm text-slate-300">Loading resources…</p>
          : error ? <p role="alert" className="p-3 text-sm text-rose-800">Couldn’t load resources. Use Refresh library to try again.</p>
          : !matches.length ? <div className="flex flex-wrap items-center gap-3 py-4 text-sm text-slate-300">
              <p role="status">{term || subject ? 'No resources match these filters.' : (kind === 'notes' ? 'No notes published yet.' : 'No PYQ books published yet.')}</p>
              {(term || subject) && <button type="button" className="prep-secondary"
                onClick={() => { setSearch(''); setSubject(''); }}>Clear filters</button>}
            </div>
          : matches.map(item => (
              <article key={item.id} className="min-w-0 space-y-3 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    {item.subject && <p className="break-words text-xs font-semibold text-teal-800">{item.subject}</p>}
                    <h3 className="break-words font-bold text-teal-900">{item.title}</h3>
                  </div>
                  {(item.hasFile ?? Boolean(item.fileUrl)) && <button type="button" className="prep-secondary" onClick={() => setOpenDocument(item)}
                    aria-label={'Read ' + item.title + ' (PDF)'}><BookOpen className="h-4 w-4" aria-hidden="true" /> Read PDF</button>}
                </div>
                {item.description && <p className="whitespace-pre-wrap break-words text-sm text-slate-300">{item.description}</p>}
                {item.content && <details className="rounded-lg bg-cream-50 px-3 py-2 text-sm">
                  <summary className="cursor-pointer font-semibold text-teal-800">Read notes</summary>
                  <div role="region" aria-label={item.title} tabIndex={0}
                    className="mt-2 max-h-[60dvh] overflow-x-hidden overflow-y-scroll overscroll-contain pr-2 [overflow-wrap:anywhere] [scrollbar-gutter:stable] [&_pre]:whitespace-pre-wrap">
                    <FormattedChatMessage content={item.content} />
                  </div>
                </details>}
              </article>
            ))
        }
      </div>
      {openDocument && (
        <Suspense fallback={<p role="status" className="text-sm">Opening the PDF reader…</p>}>
          <LibraryPdfReader key={openDocument.id} resource={openDocument} onClose={() => setOpenDocument(null)} />
        </Suspense>
      )}
    </section>
  );
}
