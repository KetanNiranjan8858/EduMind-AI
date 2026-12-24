import React, { useEffect, useRef, useState } from 'react';
import { Clock, FileText, Play } from 'lucide-react';
import { startPyqPaper } from '../../utils/api';
import { chslPapers, loadChslPractice } from '../../data/chsl/papers';
import ChslPractice from './ChslPractice';
import { usePyqPapers } from './usePyqPapers';

export default function PyqPapers({ exam, attempts, onReviewAttempt, onLaunchExam, resumeTestId, onResumeExam }) {
  const { papers, error, reload } = usePyqPapers(exam.id);
  const practice = exam.id === 'ssc_chsl' ? chslPapers : [];
  const published = papers || [];
  const [year, setYear] = useState('');
  const [starting, setStarting] = useState(null);
  const [launchError, setLaunchError] = useState('');
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  async function start(paper) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStarting(paper);
    setLaunchError('');
    try {
      const quiz = practice.includes(paper)
        ? await loadChslPractice(paper, exam.subjects)
        : (await startPyqPaper({ examId: exam.id, year: paper.year, set: paper.set }, controller.signal)).quiz;
      if (!quiz?.questions?.length) throw new Error('Could not load this paper.');
      if (!controller.signal.aborted) onLaunchExam(quiz);
    } catch (err) {
      if (!controller.signal.aborted) setLaunchError(err.message);
    } finally {
      request.current = null;
      setStarting(null);
    }
  }

  const years = [...new Set([...published, ...practice].map(paper => paper.year))].sort((a, b) => b - a);
  const latest = new Map();
  for (const attempt of attempts) {
    const id = attempt.quiz_id || attempt.quiz?.id;
    if (!String(id).startsWith('test_pyq_')) continue;
    const source = attempt.quiz?.pyqPaper || attempt.quiz?.questions?.[0]?.pyqPaper;
    const key = practice.some(paper => paper.id === id) ? id : source && source.year + ':' + source.set;
    if (key && !latest.has(key)) latest.set(key, attempt);
  }
  return (
    <section aria-labelledby="pyq-title" className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-teal-800">{exam.name}</p>
          <h1 id="pyq-title" className="text-2xl font-bold tracking-tight">Previous year papers</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-300">{practice.length
            ? 'Practise reworded questions from multiple shifts with explanations, or open a specific shift paper below.'
            : 'Choose a set to attempt the full paper in its original order.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {onResumeExam && String(resumeTestId).startsWith('test_pyq_') &&
            <button type="button" className="prep-primary" onClick={onResumeExam}>Resume paper</button>}
          {years.length > 1 && <select aria-label="Filter by year" className="prep-secondary"
            value={year} onChange={event => setYear(event.target.value)}>
            <option value="">All years</option>
            {years.map(value => <option key={value}>{value}</option>)}
          </select>}
        </div>
      </header>
      {(error || launchError) && <div role="alert" className="app-notice rounded-xl">
        {launchError || error}
        <button type="button" onClick={() => { setYear(''); setLaunchError(''); reload(); }}>Refresh papers</button>
      </div>}
      {!error && !papers && <p role="status">{practice.length ? 'Checking for additional papers…' : 'Loading papers…'}</p>}
      {papers?.length === 0 && !practice.length && <p role="status" className="rounded-xl bg-white p-5">No complete sets are available for {exam.name} yet.</p>}
      {years.filter(value => !year || String(value) === year).map(value => (
        <section key={value} aria-label={value + ' papers'}>
          <h2 className="mb-2 text-xl font-bold">{value}</h2>
          {practice.filter(paper => paper.year === value).map(paper => (
            <ChslPractice key={paper.id} paper={paper} starting={starting} onStart={() => start(paper)}
              attempt={latest.get(paper.id)} onReviewAttempt={onReviewAttempt} />
          ))}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {published.filter(paper => paper.year === value).map(paper => {
              const attempt = latest.get(value + ':' + paper.set);
              return <article key={paper.set} className="flex min-w-0 flex-col gap-3 rounded-2xl border border-sand-300 bg-white p-4">
                <h3 className="flex items-center gap-2 text-lg font-bold text-teal-900">
                  <FileText size={20} className="shrink-0" /><span className="break-words min-w-0">{paper.set}</span>
                </h3>
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  {paper.questionCount} {paper.questionCount === 1 ? 'question' : 'questions'} <span aria-hidden="true">·</span>
                  <Clock size={15} /> {paper.timeLimitMinutes} min
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  <button type="button" className="prep-primary" disabled={Boolean(starting)} onClick={() => start(paper)}
                    aria-label={(attempt ? 'Retake ' : 'Start ') + value + ' ' + paper.set}>
                    <Play size={15} />{starting === paper ? 'Opening…' : attempt ? 'Retake paper' : 'Start paper'}
                  </button>
                  {attempt && <button type="button" className="prep-secondary" onClick={() => onReviewAttempt(attempt)}>Last result</button>}
                </div>
              </article>;
            })}
          </div>
        </section>
      ))}
    </section>
  );
}
