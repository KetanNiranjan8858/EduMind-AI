import React, { useState } from 'react';
import { useAdminPasswordConfirmation } from './AdminPasswordConfirmation';
import { usePyqPapers } from '../examprep/usePyqPapers';
import { importGatePaper, savePyqPaper } from '../../utils/api';

const field = 'block w-full min-h-10 rounded-lg border border-sand-300 bg-white px-2 mt-1';
const button = 'min-h-9 rounded-lg border border-sand-300 px-3 text-sm font-semibold text-teal-800';

function PaperEditor({ examId, paper, onClose, onSaved }) {
  const confirm = useAdminPasswordConfirmation();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const gate = examId === 'gate_cs';

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const data = new FormData(event.currentTarget);
    const payload = {
      examId, year: Number(data.get('year')), set: data.get('set').trim(),
      questionCount: Number(data.get('count')), timeLimitMinutes: Number(data.get('minutes')),
      published: data.has('published'), original: paper && { year: paper.year, set: paper.set }
    };
    setSaving(true);
    setError('');
    try {
      const saved = await confirm(paper ? 'Apply these settings to the entire paper and its questions?' : 'Create this paper set?',
        password => savePyqPaper(payload, password));
      onSaved(saved);
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally { setSaving(false); }
  }

  return <form onSubmit={submit} className="space-y-3 text-sm">
    <h3 className="font-bold">{paper ? 'Edit ' + paper.year + ' · ' + paper.set : 'New paper set'}</h3>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_2fr_1fr_1fr]">
      <label>Year<input name="year" className={field} type="number" required min="1900" max="2099"
        defaultValue={paper?.year ?? new Date().getFullYear()} /></label>
      <label>{gate ? 'Set' : 'Set / shift'}<input name="set" className={field} required maxLength={50}
        defaultValue={paper?.set} placeholder={gate ? 'CS1' : 'Shift 1'} /></label>
      <label>Questions<input name="count" className={field} type="number" required min="1" max="100"
        defaultValue={paper?.questionCount ?? (gate ? 65 : 100)} /></label>
      <label>Minutes<input name="minutes" className={field} type="number" required min="1" max="300"
        defaultValue={paper?.timeLimitMinutes ?? (gate ? 180 : 60)} /></label>
    </div>
    <label className="flex items-center gap-2"><input name="published" type="checkbox" defaultChecked={paper?.published ?? true} />
      Show this set to students when complete</label>
    <p className="text-slate-300">Number questions from 1 to the total above. Changing the year or set updates every question in this paper.</p>
    {error && <p role="alert">{error}</p>}
    <div className="flex gap-2">
      <button type="submit" disabled={saving} className="rounded-lg bg-teal-800 px-3 font-semibold text-white">Save set</button>
      <button type="button" disabled={saving} className={button} onClick={onClose}>Cancel</button>
    </div>
  </form>;
}

export default function AdminPyqPapers({ examId, revision, onSelect, onImported }) {
  const { papers, archive, error, reload } = usePyqPapers(examId, true, revision);
  const confirm = useAdminPasswordConfirmation();
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  async function importMissing() {
    if (importing) return;
    setImporting(true);
    setImportError('');
    let added = 0, skipped = 0, current;
    try {
      await confirm('Import missing GATE CS papers from 2016–2024? Existing and partial sets will be skipped. Complete papers are visible to students unless hidden.', async password => {
        for (const paper of archive) {
          current = paper;
          const result = await importGatePaper(paper, password);
          if (result.added) added += result.added;
          else skipped++;
        }
      });
      onImported('Added ' + added + ' questions. Skipped ' + skipped + ' existing sets.');
    } catch (err) {
      if (added) onImported('Added ' + added + ' questions before stopping.');
      if (err.name !== 'AbortError') setImportError((current ? current.year + ' ' + current.set + ' · ' : '') + err.message + ' You can safely retry the import.');
    } finally { setImporting(false); }
  }
  const [editing, setEditing] = useState(undefined);
  const [expanded, setExpanded] = useState(true);
  const select = (paper, saved = false) => {
    setEditing(undefined);
    setExpanded(false);
    onSelect(paper, saved);
  };
  return <section aria-label="Paper sets" className="space-y-2 rounded-2xl border border-sand-300 bg-white p-3">
    {editing !== undefined
      ? <PaperEditor examId={examId} paper={editing} onClose={() => setEditing(undefined)} onSaved={paper => select(paper, true)} />
      : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" aria-expanded={expanded} className="min-h-9 font-bold text-teal-900" onClick={() => setExpanded(!expanded)}>
            {expanded ? '▾' : '▸'} Paper sets {papers && '(' + papers.length + ')'}
          </button>
          <div className="flex flex-wrap gap-2">
            {examId === 'gate_cs' && archive.length > 0 && <button type="button" className={button} disabled={importing} onClick={importMissing}>
              {importing ? 'Importing…' : 'Import GATE 2016–2024'}
            </button>}
            <button type="button" className={button} onClick={() => setEditing(null)}>+ Add set</button>
          </div>
        </div>
        {importError && <p role="alert">{importError}</p>}
        {error && <p role="alert">{error} <button className="underline" onClick={reload}>Retry</button></p>}
        {expanded && !error && !papers && <p role="status">Loading sets…</p>}
        {expanded && papers?.length === 0 && <p className="text-sm">Add a set or tag a question with a year, set and number.</p>}
        {expanded && <div className="max-h-72 overflow-y-auto divide-y divide-sand-300">
          {papers?.map(paper => (
            <div key={paper.year + ':' + paper.set} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1 basis-52">
                <strong className="break-words">{paper.year} · {paper.set}</strong>
                <p>{paper.availableCount}/{paper.questionCount} questions · {paper.timeLimitMinutes} min ·
                  {' '}{!paper.published ? 'Hidden' : paper.complete ? 'Published' : 'Incomplete'}</p>
                {!paper.complete && <p className="break-words text-xs text-slate-300">
                  {paper.missing.length ? 'Missing numbers: ' + paper.missing.slice(0, 8).join(', ') +
                    (paper.missing.length > 8 ? '…' : '') : 'Check for extra or duplicate numbers.'}
                </p>}
              </div>
              <button type="button" className={button} onClick={() => select(paper)}>Questions</button>
              <button type="button" className={button} onClick={() => setEditing(paper)}>Edit set</button>
            </div>
          ))}
        </div>}
      </>}
  </section>;
}
