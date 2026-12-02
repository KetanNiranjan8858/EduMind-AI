import React, { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { fetchAdminQuestions, generateExamPrepTest } from '../../utils/api';
import { useAdminPasswordConfirmation } from './AdminPasswordConfirmation';

const input = 'min-h-10 rounded-lg border border-sand-300 bg-white px-3 text-sm';
const button = 'min-h-9 rounded-lg border border-sand-300 bg-white px-3 text-xs font-semibold text-teal-800 disabled:opacity-50';

export default function AdminWeeklyChallenge({ examId, onPublish }) {
  const confirmAdminChange = useAdminPasswordConfirmation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState([]);
  const [minutes, setMinutes] = useState('10');
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!open) return;
    let current = true;
    const timer = window.setTimeout(() => {
      fetchAdminQuestions({ examId, search: search.trim(), page, limit: 8 })
        .then(response => { if (current) setResult(response); })
        .catch(() => { if (current) setLoadError(true); });
    }, 200);
    return () => { current = false; window.clearTimeout(timer); };
  }, [open, search, page, examId]);

  function changePage(next) {
    setResult(null);
    setLoadError(false);
    setPage(next);
  }

  function toggleQuestion(question) {
    setSelected(previous => previous.some(item => item.id === question.id)
      ? previous.filter(item => item.id !== question.id)
      : [...previous, question]);
  }

  async function publishChallenge(event) {
    event.preventDefault();
    if (publishing || !selected.length || selected.length > 10) return;
    setPublishing(true);
    setNotice(null);
    try {
      await confirmAdminChange('Publish this weekly challenge?', password => generateExamPrepTest({
        examId, publish: true, weeklyQuestionIds: selected.map(question => question.id), timeLimitMinutes: Number(minutes), difficulty: 'Mixed'
      }, password));
      setNotice({ text: 'The challenge is now featured in Exam Prep for this week.' });
      setSelected([]);
      onPublish();
    } catch (error) {
      if (error.name !== 'AbortError') setNotice({ text: error.message || 'Could not publish the challenge.', error: true });
    } finally {
      setPublishing(false);
    }
  }

  return (
    <details className="rounded-2xl border border-sand-300 bg-white p-4" onToggle={event => {
      setOpen(event.currentTarget.open);
      setLoadError(false);
    }}>
      <summary className="cursor-pointer text-sm font-bold">
        <span className="ml-1 inline-flex items-center gap-2"><Trophy className="h-4 w-4 text-teal-800" /> Publish Weekly PYQ Challenge</span>
      </summary>
      {open && (
        <form onSubmit={publishChallenge} className="mt-3 space-y-3">
          <p className="text-xs text-slate-300">Select up to 10 verified past-paper questions from the bank. The latest set you publish is featured through Sunday (India time).</p>
          <label className="block space-y-1 text-xs font-semibold">
            <span>Find questions</span>
            <input className={'block w-full ' + input} type="search" value={search} placeholder="Search question text or topic"
              onChange={event => { changePage(1); setSearch(event.target.value); }} />
          </label>
          {loadError ? <p role="alert" className="text-sm text-rose-700">Could not load questions. Reopen the picker to retry.</p>
            : !result ? <p role="status" className="text-sm text-slate-300">Loading questions…</p>
            : result.questions.length === 0 ? <p className="text-sm">No matching questions.</p>
            : (
              <div className="space-y-2">
                {result.questions.map(question => {
                  const checked = selected.some(item => item.id === question.id);
                  return (
                    <label key={question.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-sand-300 bg-cream-50 p-2.5 text-xs">
                      <input type="checkbox" checked={checked} disabled={!checked && selected.length >= 10}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-teal-800" onChange={() => toggleQuestion(question)} />
                      <span className="min-w-0 break-words">
                        {question.question}
                        <span className="mt-0.5 block text-slate-300">{[question.subjectName, question.topic, question.questionType].filter(Boolean).join(' · ')}</span>
                      </span>
                    </label>
                  );
                })}
                {result.totalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <button className={button} type="button" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous page</button>
                    <span className="text-xs">Page {page} of {result.totalPages}</span>
                    <button className={button} type="button" disabled={page >= result.totalPages} onClick={() => changePage(page + 1)}>Next page</button>
                  </div>
                )}
              </div>
            )}
          <fieldset className="space-y-2">
            <legend className="text-xs font-bold">{selected.length} of 10 selected</legend>
            {selected.map((question, index) => (
              <div key={question.id} className="flex items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate">{index + 1}. {question.question}</span>
                <button className={button} type="button" aria-label={'Remove selected question ' + (index + 1)}
                  onClick={() => toggleQuestion(question)}>Remove</button>
              </div>
            ))}
          </fieldset>
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-xs font-semibold">
              <span>Time limit (minutes)</span>
              <input className={'block w-32 ' + input} type="number" min="1" max="30" required value={minutes} onChange={event => setMinutes(event.target.value)} />
            </label>
            <button className="min-h-10 rounded-lg bg-teal-800 px-4 text-xs font-bold text-white hover:bg-teal-900 disabled:opacity-50"
              type="submit" disabled={publishing || !selected.length}>{publishing ? 'Publishing…' : 'Publish challenge'}</button>
          </div>
          {notice && <p role={notice.error ? 'alert' : 'status'} className={'text-sm ' + (notice.error ? 'text-rose-700' : 'text-teal-900')}>{notice.text}</p>}
        </form>
      )}
    </details>
  );
}
