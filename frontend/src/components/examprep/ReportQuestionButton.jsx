import React, { useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { reportExamPrepQuestion } from '../../utils/api';

export const questionReportReasons = {
  wrong_answer: 'Wrong answer key',
  unclear_wording: 'Unclear wording',
  image_problem: 'Missing or incorrect image',
  explanation_problem: 'Incorrect explanation',
  other: 'Other issue'
};

export default function ReportQuestionButton({ question }) {
  const id = useId();
  const dialog = useRef(null);
  const busy = useRef(false);
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [status, setStatus] = useState(null);
  const [sending, setSending] = useState(false);
  const [checked, setChecked] = useState(false);
  const questionId = question.dbQuestionId ?? (typeof question.id === 'string' ? question.id : null);

  if (!questionId) return null;

  function open() {
    setChecked(true);
    setReason('');
    setDetails('');
    setStatus(null);
    dialog.current.showModal();
  }

  async function submit(event) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setStatus(null);
    try {
      const result = await reportExamPrepQuestion(questionId, { reason, details });
      setStatus({ text: result.duplicate ? 'This issue is already in the admin inbox.' : 'Report sent to this exam’s admin inbox.' });
    } catch (error) {
      setStatus({ error: true, text: error.message });
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  const sent = status && !status.error;
  return (
    <>
      <label className="inline-flex min-h-10 w-fit cursor-pointer items-center gap-2 rounded-lg border border-line bg-paper px-2.5 text-xs font-semibold text-brand hover:bg-canvas">
        <input type="checkbox" checked={checked} onChange={open} className="h-4 w-4 accent-brand" /> Report question
      </label>
      <dialog ref={dialog} aria-labelledby={id} onClose={() => setChecked(false)}
        onCancel={event => { if (busy.current) event.preventDefault(); }}
        className="m-auto w-[calc(100%-1.5rem)] max-w-md ui-panel p-4 text-ink shadow-lg backdrop:bg-black/50">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id={id} className="text-base font-bold">Report question</h2>
          <button type="button" disabled={sending} aria-label="Close report" onClick={() => dialog.current.close()}
            className="grid h-9 w-9 place-items-center rounded-lg text-brand hover:bg-canvas disabled:opacity-50"><X className="h-4 w-4" /></button>
        </div>
        {status && <p role={status.error ? 'alert' : 'status'} className={'mb-3 rounded-lg p-2.5 text-sm ' + (status.error ? 'bg-error-wash text-error' : 'bg-wash text-ink')}>{status.text}</p>}
        {sent ? (
          <button type="button" onClick={() => dialog.current.close()} className="min-h-9 rounded-lg bg-button px-3 text-xs font-semibold text-white hover:bg-hover">Done</button>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <p className="line-clamp-2 break-words text-sm text-body">{question.question}</p>
            <label className="block space-y-1 text-xs font-semibold">
              <span>What’s wrong?</span>
              <select required value={reason} onChange={event => setReason(event.target.value)} className="ui-field block min-h-10 w-full px-2 text-sm">
                <option value="">Choose a reason</option>
                {Object.entries(questionReportReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-semibold">
              <span>Explain the issue</span>
              <textarea rows={4} required maxLength={500} value={details} onChange={event => setDetails(event.target.value)} className="ui-field block w-full p-2 text-sm" />
            </label>
            <button type="submit" disabled={sending || !details.trim()} className="min-h-9 rounded-lg bg-button px-3 text-xs font-semibold text-white hover:bg-hover disabled:opacity-50">
              {sending ? 'Sending…' : 'Send report'}
            </button>
          </form>
        )}
      </dialog>
    </>
  );
}
