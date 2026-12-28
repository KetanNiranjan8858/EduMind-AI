import React, { useEffect, useState } from 'react';
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { fetchLibraryResources, saveAdminLibraryResource, deleteAdminLibraryResource } from '../../utils/api';
import { useAdminPasswordConfirmation } from './AdminPasswordConfirmation';

const button = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 text-xs font-semibold text-brand hover:bg-canvas disabled:opacity-50';
const primary = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-button px-3 text-xs font-semibold text-white hover:bg-hover disabled:opacity-50';
const field = 'ui-field mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink';

function ResourceForm({ item, examId, onClose, onSaved }) {
  const confirmAdminChange = useAdminPasswordConfirmation();
  const [kind, setKind] = useState(item.kind || 'notes');
  const [content, setContent] = useState(item.content || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const hasFile = item.hasFile ?? Boolean(item.fileUrl);
  const clearsNotes = kind === 'pyq' && Boolean(content.trim() || item.content?.trim());

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const payload = new FormData(event.currentTarget);
    payload.set('examId', examId);
    const file = payload.get('file');
    if (!file?.size) payload.delete('file');
    if (!payload.get('title')?.trim()) return setError('Enter a resource title.');
    if (file?.size > 20 * 1024 * 1024) return setError('Choose a PDF smaller than 20 MB.');
    if (!file?.size && (!hasFile || payload.has('removeFile'))) {
      if (kind === 'pyq') return setError('Attach a PDF for the PYQ book.');
      if (!content.trim()) return setError('Write notes or attach a PDF.');
    }
    setSaving(true);
    setError('');
    try {
      const prompt = clearsNotes ? 'Save as a PYQ book and discard the notes text?' : 'Save this library resource?';
      await confirmAdminChange(prompt, password => saveAdminLibraryResource(payload, item.id, password));
      onSaved();
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-line bg-paper p-4">
      <h3 className="font-bold">{item.id ? 'Edit resource' : 'Add library resource'}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold">Title<input className={field} name="title" defaultValue={item.title} maxLength={180} autoFocus required /></label>
        <label className="text-xs font-semibold">Category<select className={field} name="kind" value={kind} onChange={event => setKind(event.target.value)}><option value="notes">Notes</option><option value="pyq">PYQ Books</option></select></label>
        <label className="text-xs font-semibold">Subject<input className={field} name="subject" defaultValue={item.subject} maxLength={150} /></label>
        <label className="text-xs font-semibold">Description<input className={field} name="description" defaultValue={item.description} maxLength={1000} /></label>
      </div>
      {kind === 'notes' && <label className="block text-xs font-semibold">Notes text<textarea className={field} name="content" value={content} onChange={event => setContent(event.target.value)} rows={5} maxLength={100000} /></label>}
      {clearsNotes && <p role="status" className="text-sm text-amber-ink">Saving this as a PYQ book will remove the notes text. Switch back to Notes to keep it.</p>}
      <label className="block text-xs font-semibold">{hasFile ? 'Replace PDF' : 'Attach PDF'} <span className="font-normal text-body">(20 MB maximum)</span>
        <input className={field} name="file" type="file" accept="application/pdf,.pdf" />
      </label>
      {hasFile && kind === 'notes' && <label className="flex gap-2 text-xs font-semibold"><input type="checkbox" name="removeFile" value="true" /> Remove current PDF</label>}
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className={primary}>{saving ? 'Saving…' : 'Save resource'}</button>
        <button type="button" disabled={saving} onClick={onClose} className={button}>Cancel</button>
      </div>
    </form>
  );
}

export default function AdminLibraryManager({ examId, examName }) {
  const confirmAdminChange = useAdminPasswordConfirmation();
  const [resources, setResources] = useState([]);
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchLibraryResources(examId).then(result => {
      if (active) setResources(result.resources);
    }).catch(err => {
      if (active) setError(err.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [examId, refresh]);

  async function remove(item) {
    setNotice('');
    setError('');
    try {
      await confirmAdminChange(`Remove “${item.title}” from the student library?`, password => deleteAdminLibraryResource(item.id, password));
      setResources(previous => previous.filter(resource => resource.id !== item.id));
      if (editing?.id === item.id) setEditing(null);
      setNotice('Resource removed from the student library.');
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    }
  }

  return (
    <section className="space-y-3 p-3 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen className="h-5 w-5 shrink-0 text-brand" /> {examName} library resources</h2>
        <button type="button" className={primary} onClick={() => { setNotice(''); setEditing({}); }}><Plus className="h-4 w-4" /> Add resource</button>
      </header>
      {notice && <p role="status" className="rounded-lg border border-line bg-wash px-3 py-2 text-sm text-ink">{notice}</p>}
      {editing && <ResourceForm key={editing.id || 'new'} item={editing} examId={examId} onClose={() => setEditing(null)} onSaved={() => {
        setNotice(editing.id ? 'Changes are live in the student library.' : 'Resource published to the student library.');
        setEditing(null);
        setRefresh(value => value + 1);
      }} />}
      {error && <p role="alert" className="text-sm text-error">{error} <button type="button" className="underline" onClick={() => setRefresh(value => value + 1)}>Refresh resources</button></p>}
      <div className="divide-y divide-line rounded-xl border border-line bg-paper">
        {loading ? <p role="status" className="p-4 text-sm text-body">Loading resources…</p>
          : !resources.length ? !error && <p className="p-4 text-sm text-body">Add notes or upload a PYQ book to publish it in the student library.</p>
          : resources.map(item => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold">{item.title}</p>
                <p className="text-xs text-body">{item.kind === 'notes' ? 'Notes' : 'PYQ Book'}{item.subject ? ' · ' + item.subject : ''}</p>
              </div>
              <div className="flex gap-1.5">
                <button type="button" className={button} aria-label={'Edit ' + item.title} onClick={() => { setNotice(''); setEditing(item); }}><Pencil className="h-3.5 w-3.5" /> Edit</button>
                <button type="button" className={button + ' text-error'} onClick={() => remove(item)} aria-label={'Remove ' + item.title}><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          ))}
      </div>
    </section>
  );
}
