import { examPrepPath } from '../../data/examTracks';
import React, { useEffect, useRef, useState } from 'react';
import { calculateScore, cleanQuestionStatement, hasResponse } from '../../utils/helpers';
import { Star } from 'lucide-react';
import { studyQuestionKey } from '../../utils/studyProgress';
import FormattedChatMessage from '../FormattedChatMessage';
import QuestionAnswerInput from '../QuestionAnswerInput';
import QuestionImage from '../QuestionImage';
import ThemeToggle from '../ThemeToggle';
import ReportQuestionButton from './ReportQuestionButton';

const primary = 'ui-primary';
const secondary = 'ui-secondary';

export default function QuickPracticeView({ quiz, initialDraft, onSaveDraft, onExit, onFinish, bookmarked, onToggleBookmark }) {
  const [index, setIndex] = useState(initialDraft?.index ?? 0);
  const [answers, setAnswers] = useState(initialDraft?.answers || {});
  const [checked, setChecked] = useState(initialDraft?.checked ?? false);
  const [questionTimes, setQuestionTimes] = useState(initialDraft?.questionTimes || {});
  const elapsed = useRef(initialDraft?.elapsedMs ?? 0);
  const started = useRef(null);

  function pauseClock() {
    if (started.current !== null) elapsed.current += Math.max(0, Date.now() - started.current);
    started.current = null;
  }

  // Preserve active time on resume without including a closed tab, a hidden
  // page or the period spent reading feedback after Check or Skip.
  useEffect(() => {
    function save() {
      onSaveDraft?.({ index, answers, checked, elapsedMs: elapsed.current, questionTimes });
    }
    function refreshClock() {
      pauseClock();
      if (!checked && !document.hidden) started.current = Date.now();
      save();
    }
    refreshClock();
    document.addEventListener('visibilitychange', refreshClock);
    return () => {
      document.removeEventListener('visibilitychange', refreshClock);
      pauseClock();
      save();
    };
  }, [index, answers, checked, questionTimes, onSaveDraft]);
  const question = quiz.questions[index];
  const id = question.id ?? index + 1;
  const saved = Boolean(bookmarked[studyQuestionKey(question)]?.bookmarked);
  const answer = answers[id];
  const feedback = checked ? calculateScore([question], { [question.id ?? 1]: answer }).reviewBreakdown[0] : null;
  const last = index === quiz.questions.length - 1;
  const subject = question.subjectName || question.subject || quiz.subject || '';

  function checkAnswer(skip = false) {
    if (skip) setAnswers(previous => ({ ...previous, [id]: null }));
    pauseClock();
    const seconds = Math.round(elapsed.current / 1000);
    setQuestionTimes(previous => ({ ...previous, [id]: seconds }));
    setChecked(true);
  }

  function moveNext() {
    if (last) {
      onFinish({ quiz, userAnswers: answers, questionTimes, timeTakenSeconds: Object.values(questionTimes).reduce((sum, seconds) => sum + seconds, 0) });
      return;
    }
    setIndex(index + 1);
    setChecked(false);
    elapsed.current = 0;
    window.scrollTo(0, 0);
  }

  return (
    <main className="min-h-dvh bg-canvas px-3 py-4 text-ink sm:px-6 sm:py-8">
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 break-words">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">{quiz.quizTitle}</h1>
            <p aria-live="polite" aria-atomic="true" className="text-sm text-body">Question {index + 1} of {quiz.questions.length}{subject ? ' · ' + subject : ''}</p>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button type="button" className={secondary} onClick={onExit}>Exit practice</button>
          </div>
        </header>
        <progress className="study-bar" aria-label="Practice progress" value={index + Number(checked)} max={quiz.questions.length} />
        <section className="space-y-5 ui-panel p-4 sm:p-6">
          {question.important && <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-ink"><Star size={15} aria-hidden="true" /> Important question</p>}
          {question.questionCode && <p className="break-all font-mono text-xs text-body">Question ID {question.questionCode}</p>}
          <p className="question-stem">{cleanQuestionStatement(question.question)}</p>
          <QuestionImage url={question.imageUrl} />
          <QuestionAnswerInput question={question} value={answer} disabled={checked}
            onChange={value => setAnswers(previous => ({ ...previous, [id]: value }))} />
          <label className="flex w-fit items-center gap-2 text-sm font-semibold text-brand">
            <input type="checkbox" checked={saved} onChange={() => onToggleBookmark(question)} /> Mark as important
          </label>
          {feedback && (
            <div aria-live="polite" className="space-y-2 rounded-xl border border-line bg-canvas p-4 text-sm">
              <p className="font-bold" data-feedback={feedback.isCorrect ? "success" : feedback.isAttempted ? "error" : "skip"}>{feedback.isCorrect ? 'Correct' : feedback.isAttempted ? 'Incorrect' : 'Skipped'}</p>
              <p>Correct answer <strong>{feedback.correctAnswer}</strong></p>
              <FormattedChatMessage content={feedback.explanation} />
              <a className="inline-block font-semibold text-brand underline" href={examPrepPath(quiz.track, 'library') + (subject ? '?subject=' + encodeURIComponent(subject) : '')}
                target="_blank" rel="noreferrer">Related notes and PYQ books (new tab)</a>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="mr-auto"><ReportQuestionButton key={id} question={question} /></div>
            {checked ? (
              <button type="button" className={primary} onClick={moveNext}>{last ? 'View results' : 'Next question'}</button>
            ) : (
              <>
                <button type="button" className={secondary} onClick={() => checkAnswer(true)}>Skip</button>
                <button type="button" className={primary} disabled={!hasResponse(answer)} onClick={() => checkAnswer()}>Check answer</button>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
