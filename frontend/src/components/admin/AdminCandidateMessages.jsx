import React, { useEffect, useState } from 'react';
import { Mail, RefreshCw } from 'lucide-react';
import { fetchCandidateMessages, resolveCandidateMessage } from '../../utils/api';
import { useAdminPasswordConfirmation } from './AdminPasswordConfirmation';

const button = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-teal-800 hover:bg-cream-50 disabled:opacity-45';

export default function AdminCandidateMessages({ exam, onCountChange }) {
  const confirmAdminChange = useAdminPasswordConfirmation();
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setResult(null);
    setError('');
    fetchCandidateMessages({ examId: exam.id, status, page })
      .then(data => {
        if (!active) return;
        setResult(data);
        onCountChange(exam.id, data.openCount);
      })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [exam.id, status, page, revision]);

  async function resolve(message, resolved) {
    setBusy(message.id);
    setError('');
    try {
      await confirmAdminChange(resolved ? 'Mark this problem as solved?' : 'Reopen this candidate message?',
        password => resolveCandidateMessage(exam.id, message.id, password, resolved));
      onCountChange(exam.id, Math.max(0, result.openCount + (resolved ? -1 : 1)));
      setRevision(value => value + 1);
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-3 p-3 sm:p-5" aria-labelledby="candidate-messages-title">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sand-300 bg-white p-3">
        <div>
          <h2 className="text-lg font-bold" id="candidate-messages-title">Candidate messages</h2>
          {result && <p className="text-sm">{result.totalCount} received · <strong className="text-rose-800">{result.openCount} unsolved</strong></p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Message status" value={status} className={button}
            onChange={event => { setStatus(event.target.value); setPage(1); }}>
            <option value="open">Open</option><option value="resolved">Resolved</option><option value="all">All messages</option>
          </select>
          <button type="button" className={button} onClick={() => setRevision(value => value + 1)}>
            <RefreshCw size={15} aria-hidden="true" /> Refresh
          </button>
        </div>
      </header>
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      {!result && !error && <p role="status" className="text-sm text-slate-300">Loading messages…</p>}
      {result?.messages.length === 0 && <p className="rounded-xl border border-sand-300 bg-white p-4 text-sm">No messages for this selection.</p>}
      {result?.messages.map(message => (
        <article key={message.id} className={'space-y-2 rounded-xl border bg-white p-4 ' + (message.resolvedAt ? 'border-sand-300' : 'border-rose-300')}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="break-all font-semibold">{message.email}</h3>
            <span className="text-xs text-slate-300">{message.category} · {new Date(message.createdAt).toLocaleString()}</span>
          </div>
          <p className="whitespace-pre-wrap break-words text-sm">{message.message}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a className={button} href={'mailto:' + encodeURIComponent(message.email).replace('%40', '@') + '?subject=' + encodeURIComponent(exam.name + ' | EduMind AI ' + message.category)}>
              <Mail size={15} aria-hidden="true" /> Reply by email
            </a>
            <label className={button}>
              <input type="checkbox" className="h-4 w-4 accent-teal-800" checked={Boolean(message.resolvedAt)}
                disabled={busy !== null} onChange={event => resolve(message, event.target.checked)} />
              {busy === message.id ? 'Saving…' : 'Problem solved'}
            </label>
          </div>
        </article>
      ))}
      {result?.pageCount > 1 && <div className="flex items-center gap-2 text-sm">
        <button type="button" className={button} disabled={result.page === 1} onClick={() => setPage(result.page - 1)}>Previous</button>
        <span>Page {result.page} of {result.pageCount}</span>
        <button type="button" className={button} disabled={result.page === result.pageCount} onClick={() => setPage(result.page + 1)}>Next</button>
      </div>}
    </section>
  );
}
