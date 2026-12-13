import { examPrepPath } from '../../data/examTracks';
import React, { useEffect, useState } from 'react';
import { calculateScore, cleanQuestionStatement, hasResponse } from '../../utils/helpers';
import { Bookmark, Star } from 'lucide-react';
import { studyQuestionKey } from '../../utils/studyProgress';
import FormattedChatMessage from '../FormattedChatMessage';
import QuestionAnswerInput from '../QuestionAnswerInput';
import QuestionImage from '../QuestionImage';
import ReportQuestionButton from './ReportQuestionButton';

const primary = 'min-h-10 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50';
const secondary = 'min-h-10 rounded-xl border border-sand-300 bg-white px-4 text-sm font-semibold text-teal-800 hover:bg-cream-50';

export default function QuickPracticeView({ quiz, initialDraft, onSaveDraft, onExit, onFinish, bookmarked, onToggleBookmark }) {
  const [index, setIndex] = useState(initialDraft?.index ?? 0);
  const [answers, setAnswers] = useState(initialDraft?.answers || {});
  const [checked, setChecked] = useState(initialDraft?.checked ?? false);
  const [startedAt] = useState(initialDraft?.startedAt ?? Date.now());
  const [questionStartedAt, setQuestionStartedAt] = useState(initialDraft?.questionStartedAt ?? startedAt);
  const [questionTimes, setQuestionTimes] = useState(initialDraft?.questionTimes || {});
  useEffect(() => {
    onSaveDraft?.({ index, answers, checked, startedAt, questionStartedAt, questionTimes });
  }, [index, answers, checked, startedAt, questionStartedAt, questionTimes, onSaveDraft]);
  const question = quiz.questions[index];
  const id = question.id ?? index + 1;
  const saved = Boolean(bookmarked[studyQuestionKey(question)]?.bookmarked);
  const answer = answers[id];
  const feedback = checked ? calculateScore([question], { [question.id ?? 1]: answer }).reviewBreakdown[0] : null;
  const last = index === quiz.questions.length - 1;
  const subject = question.subjectName || question.subject || quiz.subject || '';

  function checkAnswer(skip = false) {
    if (skip) setAnswers(previous => ({ ...previous, [id]: null }));
    setQuestionTimes(previous => ({ ...previous, [id]: Math.round((Date.now() - questionStartedAt) / 1000) }));
    setChecked(true);
  }

  function moveNext() {
    if (last) {
      onFinish({ quiz, userAnswers: answers, questionTimes, timeTakenSeconds: Math.floor((Date.now() - startedAt) / 1000) });
      return;
    }
    setIndex(index + 1);
    setChecked(false);
    setQuestionStartedAt(Date.now());
    window.scrollTo(0, 0);
  }

  return (
    <main className="min-h-dvh bg-cream-50 px-3 py-4 text-slate-100 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-teal-900">{quiz.quizTitle}</h1>
            <p className="text-sm text-slate-300">Question {index + 1} of {quiz.questions.length}{subject ? ' · ' + subject : ''}</p>
          </div>
          <button type="button" className={secondary} onClick={onExit}>Exit practice</button>
        </header>
        <progress className="block h-2 w-full accent-teal-800" aria-label="Practice progress" value={index + Number(checked)} max={quiz.questions.length} />
        <section className="space-y-5 rounded-2xl border border-sand-300 bg-white p-4 shadow-sm sm:p-6">
          {question.important && <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800"><Star size={15} aria-hidden="true" /> Important question</p>}
          {question.questionCode && <p className="break-all font-mono text-xs text-slate-300">Question ID {question.questionCode}</p>}
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 whitespace-pre-wrap break-words text-lg font-semibold leading-relaxed sm:text-xl">{cleanQuestionStatement(question.question)}</p>
            <button aria-label="Bookmark question" aria-pressed={saved} onClick={() => onToggleBookmark(question)}
              type="button" className="shrink-0 rounded-lg border border-sand-300 p-2.5 text-teal-800 hover:bg-cream-50">
              <Bookmark className={'h-4 w-4 ' + (saved ? 'fill-current' : '')} />
            </button>
          </div>
          <QuestionImage url={question.imageUrl} />
          <QuestionAnswerInput question={question} value={answer} disabled={checked}
            onChange={value => setAnswers(previous => ({ ...previous, [id]: value }))} />
          {feedback && (
            <div aria-live="polite" className="space-y-2 rounded-xl border border-sand-300 bg-cream-50 p-4 text-sm">
              <p className="font-bold text-teal-800">{feedback.isCorrect ? 'Correct' : feedback.isAttempted ? 'Incorrect' : 'Skipped'}</p>
              <p>Correct answer <strong>{feedback.correctAnswer}</strong></p>
              <FormattedChatMessage content={feedback.explanation} />
              <a className="inline-block font-semibold text-teal-800 underline" href={examPrepPath(quiz.track, 'library') + (subject ? '?subject=' + encodeURIComponent(subject) : '')}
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
