import React, { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowUpRight, FileUp, X } from 'lucide-react';
import ModalDialog from '../ModalDialog';
import { discardDraft, readDraft, saveDraft } from '../../utils/examDrafts';
import { choices, parseKey, sheetKey, sheetStats, size } from '../../data/cgl/sheet';

const LocalPaper = lazy(() => import('./LocalPaper'));
const blank = { answers: {}, page: 0, key: '' };

export default function CglSheet({ paper, accountId, onClose }) {
  const storageKey = sheetKey(accountId, paper.id);
  const [sheet, setSheet] = useState(() => {
    const draft = readDraft(storageKey);
    return draft?.answers && typeof draft.key === 'string' && Number.isInteger(draft.page) && draft.page >= 0 && draft.page < 10 ? draft : blank;
  });
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [temporary, setTemporary] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const { answers, page, key } = sheet;
  const answerKey = parseKey(key);
  const stats = sheetStats(answers, answerKey);
  useEffect(() => {
    if (sheet === blank) discardDraft(storageKey);
    else setTemporary(!saveDraft(storageKey, sheet));
  }, [sheet, storageKey]);

  function selectFile(event) {
    const pdf = event.target.files?.[0];
    if (!pdf) return;
    event.target.value = '';
    if (!/\.pdf$/i.test(pdf.name) || pdf.size > 50 * 1024 * 1024) {
      setError('Choose a PDF of up to 50 MB.');
      return;
    }
    setFile(pdf);
    setError('');
  }
  function answer(index, value) {
    setSheet(current => {
      const answers = { ...current.answers };
      if (answers[index] === value) delete answers[index];
      else answers[index] = value;
      return { ...current, answers };
    });
  }
  return <ModalDialog label="SSC CGL Tier I answer sheet" onClose={onClose} className="cgl-dialog">
    <div className="cgl-workspace">
      <header className="cgl-head">
        <div>
          <h2 className="text-lg font-bold">Tier I · {paper.dateLabel} · {paper.label}</h2>
          <p className="text-sm text-body">100 questions · +2 correct · −0.5 wrong</p>
        </div>
        <button className="prep-secondary" type="button" onClick={onClose} aria-label="Close answer sheet"><X size={18} /><span className="hidden sm:inline">Close</span></button>
      </header>
      <div className="cgl-panes">
        <section className="cgl-reader" aria-label="Question paper">
          <div className="cgl-actions">
            <a href={paper.url} className="cgl-link" target="_blank" rel="noopener noreferrer">
              Open {paper.provider} <ArrowUpRight size={15} aria-hidden="true" />
            </a>
            <label className="prep-secondary cursor-pointer focus-within:ring-2 focus-within:ring-brand">
              <FileUp size={16} aria-hidden="true" />{file ? 'Change PDF' : 'Choose PDF'}
              <input className="sr-only" type="file" accept="application/pdf,.pdf" onChange={selectFile} />
            </label>
          </div>
          {error && <p role="alert">{error}</p>}
          {file ? <Suspense fallback={<p role="status">Opening PDF…</p>}><LocalPaper file={file} /></Suspense>
            : <div className="cgl-instructions">
              <h3 className="font-semibold">Use the same option order as your paper</h3>
              <p>Tap A–D to answer. Tap again to clear. You can paste a matching key below for a score.</p>
              <p>Answers stay on this device, separate from mock results. Reopen the PDF when you return.</p>
            </div>}
        </section>
        <section className="cgl-responses" aria-label="Answers">
          <div className="cgl-tally" role="status">
            <strong>{stats.attempted} answered · {stats.skipped} skipped</strong>
            {answerKey && <p>{stats.correct} correct · {stats.wrong} wrong · <strong>{stats.score} / 200</strong></p>}
          </div>
          {temporary && <p role="alert">Device storage is unavailable. Keep this tab open to retain your answers.</p>}
          <div className="cgl-pager">
            <button type="button" className="prep-secondary" disabled={!page} onClick={() => setSheet({ ...sheet, page: page - 1 })}>Previous</button>
            <select className="ui-field" aria-label="Question range" value={page} onChange={event => setSheet({ ...sheet, page: Number(event.target.value) })}>
              {Array.from({ length: size / 10 }, (_, i) => <option key={i} value={i}>Q {10 * i + 1}–{10 * i + 10}</option>)}
            </select>
            <button type="button" className="prep-secondary" disabled={page === 9} onClick={() => setSheet({ ...sheet, page: page + 1 })}>Next</button>
          </div>
          {Array.from({ length: 10 }, (_, offset) => {
            const index = page * 10 + offset;
            return <div key={index} className="cgl-bubbles" role="group" aria-label={'Question ' + (index + 1)}>
              <span>{index + 1}</span>
              {choices.map(option => <button type="button" key={option} aria-pressed={answers[index] === option}
                data-correct={answerKey ? answerKey[index] === option : undefined}
                onClick={() => answer(index, option)}>{option}</button>)}
              {answerKey && <small>Key {answerKey[index]}</small>}
            </div>;
          })}
          <details open={Boolean(key) || undefined}>
            <summary className="cgl-link cursor-pointer">Check with your answer key</summary>
            <label>Paste 100 answers in order using A–D or 1–4, without question numbers.
              <textarea value={key} rows={3} className="ui-field w-full my-2 p-2" autoComplete="off" spellCheck={false}
                onChange={event => setSheet({ ...sheet, key: event.target.value })} />
            </label>
            {key && !answerKey && <p role="alert">A complete 100-answer key is needed to score this sheet. Spaces and commas are allowed.</p>}
            <p>Check the question and option order before using this score. The source key may be provisional.</p>
          </details>
          <div className="cgl-actions">
            <p>{temporary ? 'Saved in this tab' : 'Answers saved on this device'}</p>
            <button className="cgl-link" type="button" onClick={() => setConfirm(true)}>Reset sheet</button>
          </div>
          {confirm && <div className="cgl-actions">
            <strong>Clear answers and key?</strong>
            <button className="prep-secondary" type="button" onClick={() => setConfirm(false)}>Cancel</button>
            <button className="prep-primary" type="button" onClick={() => { setSheet(blank); setTemporary(false); setConfirm(false); }}>Clear sheet</button>
          </div>}
        </section>
      </div>
    </div>
  </ModalDialog>;
}
