import { isExamPrepTrack } from '../data/examTracks';
import QuestionAnswerInput from './QuestionAnswerInput';
import QuestionImage from './QuestionImage';
import ModalDialog from './ModalDialog';
import ThemeToggle from './ThemeToggle';
import ReportQuestionButton from './examprep/ReportQuestionButton';
import React, { useState, useEffect, useRef } from 'react';
import {
  Clock,
  AlertCircle,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Send,
  Star,
  Shield,
  Award
} from 'lucide-react';
import { getQuestionRules, hasResponse, formatTime, cleanQuestionStatement } from '../utils/helpers';
import { studyQuestionKey } from '../utils/studyProgress';
import { readDraft, saveDraft } from '../utils/examDrafts';

export default function ExamView(props) {
  const { quiz, onExit } = props;
  if (!quiz || !quiz.questions || quiz.questions.length === 0) {
    return (
      <div className="min-h-screen bg-[#F4EFE6] flex items-center justify-center p-6 text-center font-sans">
        <div className="bg-white border border-[#E6DFD3] p-8 rounded-2xl max-w-md shadow-sm">
          <AlertCircle className="w-12 h-12 text-[#173F3D] mx-auto mb-4" />
          <h2 className="text-lg font-bold text-[#1C1917] mb-2">No Active Exam Data</h2>
          <p className="text-xs text-[#78716C] mb-6 leading-relaxed">
            This exam has no available questions. Return to your dashboard to choose another paper.
          </p>
          <button
            onClick={onExit}
            className="px-4 py-2 bg-[#173F3D] hover:bg-[#102B2A] text-white text-xs font-semibold rounded-xl transition-colors shadow-sm"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return <TimedExam {...props} />;
}

function TimedExam({ quiz, onSubmitExam, onExit, accountKey, bookmarked, onToggleBookmark }) {
  const questions = quiz.questions;
  const totalQuestions = questions.length;

  const examStorageKey = "edumind_cbt_session_" + accountKey + "_" + (quiz.sessionId || quiz.generatedAt || 'active');
  const saved = useRef(null);
  if (saved.current === null) saved.current = readDraft(examStorageKey) || {};
  const [temporary, setTemporary] = useState(Boolean(quiz.temporary));
  const duration = Math.max(1, Math.round((Number(quiz.timeLimitMinutes) || totalQuestions) * 60));
  const [deadline] = useState(() => quiz.deadline || saved.current.deadline || Date.now() + duration * 1000);
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  const submitted = useRef(false);
  const [currentIndex, setCurrentIndex] = useState(() => Math.min(totalQuestions - 1, Math.max(0, saved.current.currentIndex || 0)));
  const [userAnswers, setUserAnswers] = useState(saved.current.userAnswers || {});
  const [questionStatus, setQuestionStatus] = useState(saved.current.questionStatus || { [questions[0].id ?? 1]: 'not_answered' });
  const [questionTimes, setQuestionTimes] = useState(saved.current.questionTimes || {});
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showQuestionPalette, setShowQuestionPalette] = useState(false);

  const activeQuestion = questions[currentIndex];
  const activeQuestionId = activeQuestion.id ?? currentIndex + 1;
  const rules = getQuestionRules(activeQuestion);
  const lastQuestion = currentIndex === totalQuestions - 1;

  useEffect(() => {
    function updateCountdown() {
      setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    }
    const timer = setInterval(updateCountdown, 250);
    window.addEventListener('focus', updateCountdown);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', updateCountdown);
    };
  }, [deadline]);

  useEffect(() => {
    if (remaining === 0) handleFinalSubmit();
  }, [remaining]);

  // Save session state to localStorage on update
  useEffect(() => {
    if (submitted.current) return;
    const persisted = saveDraft(examStorageKey, { userAnswers, questionStatus, questionTimes, currentIndex, deadline });
    if (!persisted) setTemporary(true);
  }, [userAnswers, questionStatus, questionTimes, currentIndex, examStorageKey, deadline]);

  // Per-question active time counter (tracks time spent on current question)
  useEffect(() => {
    const timer = setInterval(() => {
      setQuestionTimes((prev) => ({
        ...prev,
        [activeQuestionId]: (prev[activeQuestionId] || 0) + 1
      }));
    }, 1000);

    return () => clearInterval(timer);
  }, [activeQuestionId]);

  function handleSelectOption(optKey) {
    if (Date.now() >= deadline) return;
    setUserAnswers(prev => ({ ...prev, [activeQuestionId]: optKey }));
    setQuestionStatus(prev => prev[activeQuestionId] === 'marked' ? prev : ({
      ...prev, [activeQuestionId]: hasResponse(optKey) ? 'answered' : 'not_answered'
    }));
  }

  function handleClearResponse() {
    if (Date.now() >= deadline) return;
    setUserAnswers((prev) => {
      const copy = { ...prev };
      delete copy[activeQuestionId];
      return copy;
    });

    setQuestionStatus((prev) => ({
      ...prev,
      [activeQuestionId]: 'not_answered'
    }));
  }

  function handleSaveAndNext() {
    const hasAnswer = hasResponse(userAnswers[activeQuestionId]);

    setQuestionStatus((prev) => ({
      ...prev,
      [activeQuestionId]: hasAnswer ? 'answered' : 'not_answered'
    }));

    if (lastQuestion) setShowSubmitModal(true);
    else goToQuestion(currentIndex + 1);
  }

  function handleMarkForReviewAndNext() {
    setQuestionStatus((prev) => ({
      ...prev,
      [activeQuestionId]: 'marked'
    }));

    if (currentIndex < totalQuestions - 1) {
      goToQuestion(currentIndex + 1);
    }
  }

  function goToQuestion(index) {
    if (index < 0 || index >= totalQuestions) return;

    // If moving to a question that hasn't been visited, mark it as not_answered
    const targetQ = questions[index];
    const targetId = targetQ.id ?? index + 1;

    setQuestionStatus((prev) => {
      if (prev[targetId] === 'not_visited' || !prev[targetId]) {
        return {
          ...prev,
          [targetId]: 'not_answered'
        };
      }
      return prev;
    });

    setCurrentIndex(index);
    setShowQuestionPalette(false);
  }

  function handleFinalSubmit() {
    if (submitted.current) return;
    submitted.current = true;
    const timeLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    onSubmitExam({
      quiz, userAnswers, questionTimes,
      timeTakenSeconds: Math.min(duration, Math.max(0, duration - timeLeft)),
      timedOut: timeLeft === 0
    });
  }

  const submittedAnswerCount = questions.filter((question, index) => hasResponse(userAnswers[question.id ?? index + 1])).length;

  // Calculate live legend counts
  const statusCounts = {
    answered: 0,
    not_answered: 0,
    marked: 0,
    not_visited: 0
  };

  questions.forEach((q, idx) => {
    const qId = q.id ?? idx + 1;
    const st = questionStatus[qId] || 'not_visited';
    if (statusCounts[st] !== undefined) {
      statusCounts[st]++;
    } else {
      statusCounts.not_visited++;
    }
  });

  return (
    <div className="bg-dark-950 text-slate-100 flex h-dvh flex-col overflow-hidden">
      <header className="shrink-0 border-b border-sand-300 bg-white px-3 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 md:flex-nowrap">
          <div className="flex min-w-0 flex-auto items-center gap-2 sm:gap-3 md:flex-1">
            <div className="hidden shrink-0 rounded-lg bg-teal-800 p-2 text-white sm:block">
              <Award className="h-5 w-5" />
            </div>
            <h1 title={quiz.quizTitle} className="mr-auto min-w-0 line-clamp-2 break-words text-sm font-bold leading-snug text-slate-100">
              {quiz.quizTitle || 'CBT Examination Portal'}
            </h1>
            <span className="shrink-0 rounded-full border border-sand-300 bg-cream-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
              {quiz.difficulty || 'Medium'}
            </span>
            <ThemeToggle />
          </div>

          <div className="grid w-full grid-cols-2 items-center gap-1.5 min-[480px]:flex min-[480px]:justify-between md:w-auto md:shrink-0">
            <div className="flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2 text-teal-900">
              <Clock className="h-4 w-4 shrink-0" />
              <span className="sr-only text-xs font-medium sm:not-sr-only">Time left</span>
              <span className="font-mono text-sm font-bold tabular-nums">{formatTime(remaining)}</span>
            </div>
            <button type="button" onClick={onExit} title="The countdown continues while you are away"
              className="min-h-9 rounded-lg border border-sand-300 px-2.5 text-xs font-semibold text-teal-800 hover:bg-cream-50">
              Leave exam
            </button>
            <button
              type="button"
              aria-expanded={showQuestionPalette}
              aria-controls="exam-question-palette"
              onClick={() => setShowQuestionPalette(open => !open)}
              className="min-h-9 rounded-lg border border-sand-300 px-2.5 text-xs font-semibold text-teal-800 hover:bg-cream-50 md:hidden"
            >
              {showQuestionPalette ? 'Close questions' : 'Questions'}
            </button>
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-teal-800 px-2.5 text-xs font-semibold text-white hover:bg-teal-900"
            >
              <Send className="hidden h-4 w-4 sm:block" />
              <span>Submit exam</span>
            </button>
          </div>
        </div>
      </header>
      {temporary && <p className="app-notice" role="status">Browser storage is unavailable. Keep this tab open and avoid refreshing until you submit.</p>}

      <div className="relative flex min-h-0 flex-1">
        <main className={`${showQuestionPalette ? 'hidden' : 'flex'} min-w-0 flex-1 flex-col md:flex md:border-r md:border-sand-300`}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-sand-300 bg-cream-50 px-4 py-2.5 text-xs sm:px-6">
            <h2 aria-live="polite" aria-atomic="true" className="text-sm font-bold text-slate-100">Question {currentIndex + 1} of {totalQuestions}</h2>
            <span className="text-slate-300">
              {rules.type} · Marks <strong className="text-emerald-800">+{rules.marks}</strong>
              <span className="mx-1.5" aria-hidden="true">·</span>
              Penalty <strong className="text-rose-800">−{rules.negativeMarks}</strong>
            </span>
          </div>

          <div key={activeQuestionId} role="region" aria-label="Question and answer options" tabIndex={0}
            className="min-h-0 flex-1 overflow-y-auto">
            <div className="max-w-3xl space-y-5 p-4 sm:p-7">
              {activeQuestion.important && <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800"><Star size={15} aria-hidden="true" /> Important question</p>}
              {activeQuestion.questionCode && <p className="break-all font-mono text-xs text-slate-300">Question ID {activeQuestion.questionCode}</p>}
              <p className="whitespace-pre-wrap break-words text-base font-medium leading-relaxed text-slate-100">
                {cleanQuestionStatement(activeQuestion.question, quiz?.sourceFiles)}
              </p>
              <QuestionImage url={activeQuestion.imageUrl} />
              <QuestionAnswerInput question={activeQuestion} value={userAnswers[activeQuestionId]} onChange={handleSelectOption} disabled={remaining === 0} />
              {onToggleBookmark && <label className="flex w-fit items-center gap-2 text-sm font-semibold text-teal-800">
                <input type="checkbox" checked={Boolean(bookmarked?.[studyQuestionKey(activeQuestion)]?.bookmarked)}
                  onChange={() => onToggleBookmark(activeQuestion)} /> Mark as important
              </label>}
              {isExamPrepTrack(quiz.track) && <ReportQuestionButton key={activeQuestionId} question={activeQuestion} />}
            </div>
          </div>

          {/* Bottom Controls Bar */}
          <footer className="grid shrink-0 grid-cols-2 gap-2 border-t border-sand-300 bg-white p-2.5 sm:max-md:grid-cols-4 lg:flex lg:items-center lg:justify-between">
            <div className="contents lg:flex lg:items-center lg:gap-2">
              <button
                type="button"
                onClick={handleClearResponse}
                disabled={userAnswers[activeQuestionId] === undefined}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-sand-300 px-2.5 text-xs font-semibold text-slate-200 hover:bg-cream-50 disabled:opacity-45"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                <span>Clear Response</span>
              </button>

              <button
                type="button"
                onClick={handleMarkForReviewAndNext}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
              >
                <Bookmark className="h-3.5 w-3.5 shrink-0" />
                <span>{lastQuestion ? 'Mark for review' : 'Mark & next'}</span>
              </button>
            </div>

            <div className="contents lg:flex lg:items-center lg:gap-2">
              <button
                type="button"
                onClick={() => goToQuestion(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="flex min-h-10 items-center justify-center gap-1 rounded-lg border border-sand-300 px-2.5 text-xs font-semibold text-slate-200 hover:bg-cream-50 disabled:opacity-45"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={handleSaveAndNext}
                className="flex min-h-10 items-center justify-center gap-1 rounded-lg bg-teal-800 px-3 text-xs font-semibold text-white hover:bg-teal-900"
              >
                <span>{lastQuestion ? 'Save & review' : 'Save & next'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </footer>
        </main>

        <aside
          id="exam-question-palette"
          aria-label="Question navigation"
          className={`${showQuestionPalette ? 'flex' : 'hidden'} min-w-0 flex-1 flex-col overflow-y-auto bg-white md:flex md:w-72 md:flex-none lg:w-80`}
        >
          {/* Color-Coded Status Legend */}
          <div className="p-4 border-b border-slate-800 space-y-2 text-xs">
            <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
              Question Palette Legend
            </h4>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-cyan-600 text-white font-bold flex items-center justify-center text-[10px] shadow-sm shadow-cyan-600/20">
                  {statusCounts.answered}
                </span>
                <span className="text-slate-300">Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-indigo-600 text-white font-bold flex items-center justify-center text-[10px] shadow-sm shadow-indigo-600/20">
                  {statusCounts.marked}
                </span>
                <span className="text-slate-300">Marked for Review</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-slate-700 text-slate-200 font-bold flex items-center justify-center text-[10px]">
                  {statusCounts.not_answered}
                </span>
                <span className="text-slate-300">Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-dark-950 text-slate-500 border border-slate-800 font-bold flex items-center justify-center text-[10px]">
                  {statusCounts.not_visited}
                </span>
                <span className="text-slate-400">Not Visited</span>
              </div>
            </div>
          </div>

          {/* Question Grid Buttons */}
          <div className="flex-1 p-4">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-3">
              Navigate to Question
            </div>
            <div className="grid grid-cols-5 gap-2.5">
              {questions.map((q, idx) => {
                const qId = q.id ?? idx + 1;
                const status = questionStatus[qId] || 'not_visited';
                const isCurrent = idx === currentIndex;

                let colorClass = 'bg-dark-950 text-slate-400 border-slate-800 hover:border-slate-700';
                if (status === 'answered') {
                  colorClass = 'bg-cyan-600 text-white border-cyan-500 shadow-sm shadow-cyan-600/20';
                } else if (status === 'marked') {
                  colorClass = 'bg-indigo-600 text-white border-indigo-500 shadow-sm shadow-indigo-600/20';
                } else if (status === 'not_answered') {
                  colorClass = 'bg-slate-700 text-slate-200 border-slate-600 shadow-sm';
                } else if (status === 'not_visited') {
                  colorClass = 'bg-dark-950 text-slate-500 border-slate-800 hover:bg-dark-850';
                }

                return (
                  <button
                    key={qId}
                    type="button"
                    onClick={() => goToQuestion(idx)}
                    aria-current={isCurrent ? 'step' : undefined}
                    aria-label={'Question ' + (idx + 1) + ', ' + status.replaceAll('_', ' ')}
                    className={`h-9 rounded-lg font-mono text-xs font-bold border transition-all flex items-center justify-center relative cursor-pointer ${colorClass} ${
                      isCurrent ? 'ring-2 ring-teal-800 ring-offset-2 ring-offset-white' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

        </aside>
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <ModalDialog label="Submit examination" onClose={() => setShowSubmitModal(false)} className="max-w-md">
          <div className="bg-dark-900 border border-slate-700 rounded-2xl w-full shadow-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-brand-500/10 text-brand-400 rounded-xl border border-brand-500/20">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-100 text-base">Submit Examination?</h3>
                <p className="text-xs text-slate-400">Review your attempt summary before final submission.</p>
              </div>
            </div>

            {/* Summary Grid */}
            <div className="grid gap-1 rounded-xl bg-dark-950 p-2 text-sm min-[430px]:grid-cols-2">
              <div className="flex items-center justify-between p-2 rounded bg-dark-900">
                <span className="text-slate-400">Total Questions:</span>
                <strong className="text-slate-100 font-mono">{totalQuestions}</strong>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-dark-900">
                <span className="text-emerald-800">Answered:</span>
                <strong className="text-emerald-800 font-mono">{submittedAnswerCount}</strong>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-dark-900">
                <span className="text-rose-800">Unanswered:</span>
                <strong className="text-rose-800 font-mono">{totalQuestions - submittedAnswerCount}</strong>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-dark-900">
                <span className="text-blue-800">Marked for Review:</span>
                <strong className="text-blue-800 font-mono">{statusCounts.marked}</strong>
              </div>
            </div>

            <div className="text-xs text-amber-900 bg-amber-500/10 p-3 rounded-xl border border-amber-500/20">
              Answers marked for review still count. You can’t change any answers after submission.
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                data-initial-focus
                onClick={() => setShowSubmitModal(false)}
                className="px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-cream-50 rounded-xl"
              >
                Resume Test
              </button>
              <button
                type="button"
                onClick={handleFinalSubmit}
                className="px-4 py-2.5 bg-teal-800 hover:bg-teal-900 text-white text-sm font-semibold rounded-xl"
              >
                Submit paper
              </button>
            </div>
          </div>
        </ModalDialog>
      )}
    </div>
  );
}
