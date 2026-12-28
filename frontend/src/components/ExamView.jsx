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
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6 text-center font-sans">
        <div className="ui-panel p-8 max-w-md">
          <AlertCircle className="w-12 h-12 text-brand mx-auto mb-4" />
          <h2 className="text-lg font-bold text-ink mb-2">No Active Exam Data</h2>
          <p className="text-xs text-muted mb-6 leading-relaxed">
            This exam has no available questions. Return to your dashboard to choose another paper.
          </p>
          <button
            onClick={onExit}
            className="px-4 py-2 bg-button hover:bg-hover text-white text-xs font-semibold rounded-xl transition-colors"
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
    <div className="timed-exam text-ink flex h-dvh flex-col overflow-hidden">
      <header className="shrink-0 border-b border-line bg-paper px-3 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 md:flex-nowrap">
          <div className="flex min-w-0 flex-auto items-center gap-2 sm:gap-3 md:flex-1">
            <div className="hidden shrink-0 rounded-lg bg-button p-2 text-white sm:block">
              <Award className="h-5 w-5" />
            </div>
            <h1 title={quiz.quizTitle} className="mr-auto min-w-0 line-clamp-2 break-words text-base font-bold leading-snug text-ink">
              {quiz.quizTitle || 'CBT Examination Portal'}
            </h1>
            <span className="shrink-0 rounded-full border border-line bg-canvas px-2 py-0.5 text-[11px] font-semibold text-brand">
              {quiz.difficulty || 'Medium'}
            </span>
            <ThemeToggle />
          </div>

          <div className="grid w-full grid-cols-2 items-center gap-1.5 min-[480px]:flex min-[480px]:justify-between md:w-auto md:shrink-0">
            <div className="exam-clock" role="timer" aria-label="Time remaining" data-urgent={remaining <= 60}>
              <Clock className="h-4 w-4 shrink-0" />
              <span className="sr-only text-xs font-medium sm:not-sr-only">Time left</span>
              <span className="font-mono text-sm font-bold tabular-nums">{formatTime(remaining)}</span>
            </div>
            <button type="button" onClick={onExit} title="The countdown continues while you are away"
              className="min-h-9 rounded-lg border border-line px-2.5 text-xs font-semibold text-brand hover:bg-canvas">
              Leave exam
            </button>
            <button
              type="button"
              aria-expanded={showQuestionPalette}
              aria-controls="exam-question-palette"
              onClick={() => setShowQuestionPalette(open => !open)}
              className="min-h-9 rounded-lg border border-line px-2.5 text-xs font-semibold text-brand hover:bg-canvas md:hidden"
            >
              {showQuestionPalette ? 'Close questions' : 'Questions'}
            </button>
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-button px-2.5 text-xs font-semibold text-white hover:bg-hover"
            >
              <Send className="hidden h-4 w-4 sm:block" />
              <span>Submit exam</span>
            </button>
          </div>
        </div>
      </header>
      {temporary && <p className="app-notice" role="status">Browser storage is unavailable. Keep this tab open and avoid refreshing until you submit.</p>}

      <div className="relative flex min-h-0 flex-1">
        <main className={`${showQuestionPalette ? 'hidden' : 'flex'} min-w-0 flex-1 flex-col md:flex md:border-r md:border-line`}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line bg-canvas px-4 py-2.5 text-xs sm:px-6">
            <h2 aria-live="polite" aria-atomic="true" className="text-sm font-bold text-ink">Question {currentIndex + 1} of {totalQuestions}</h2>
            <span className="text-body">
              {rules.type} · Marks <strong className="text-mint-ink">+{rules.marks}</strong>
              <span className="mx-1.5" aria-hidden="true">·</span>
              Penalty <strong className="text-error">−{rules.negativeMarks}</strong>
            </span>
          </div>

          <div key={activeQuestionId} role="region" aria-label="Question and answer options" tabIndex={0}
            className="min-h-0 flex-1 overflow-y-auto">
            <div className="question-body mx-auto max-w-3xl space-y-5">
              {activeQuestion.important && <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-ink"><Star size={15} aria-hidden="true" /> Important question</p>}
              {activeQuestion.questionCode && <p className="break-all font-mono text-xs text-body">Question ID {activeQuestion.questionCode}</p>}
              <p className="question-stem">
                {cleanQuestionStatement(activeQuestion.question, quiz?.sourceFiles)}
              </p>
              <QuestionImage url={activeQuestion.imageUrl} />
              <QuestionAnswerInput question={activeQuestion} value={userAnswers[activeQuestionId]} onChange={handleSelectOption} disabled={remaining === 0} />
              {onToggleBookmark && <label className="flex w-fit items-center gap-2 text-sm font-semibold text-brand">
                <input type="checkbox" checked={Boolean(bookmarked?.[studyQuestionKey(activeQuestion)]?.bookmarked)}
                  onChange={() => onToggleBookmark(activeQuestion)} /> Mark as important
              </label>}
              {isExamPrepTrack(quiz.track) && <ReportQuestionButton key={activeQuestionId} question={activeQuestion} />}
            </div>
          </div>

          {/* Bottom Controls Bar */}
          <footer className="grid shrink-0 grid-cols-2 gap-2 border-t border-line bg-paper p-2.5 sm:max-md:grid-cols-4 lg:flex lg:items-center lg:justify-between">
            <div className="contents lg:flex lg:items-center lg:gap-2">
              <button
                type="button"
                onClick={handleClearResponse}
                disabled={userAnswers[activeQuestionId] === undefined}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-line px-2.5 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-45"
              >
                <RotateCcw className="w-3.5 h-3.5 text-body" />
                <span>Clear Response</span>
              </button>

              <button
                type="button"
                onClick={handleMarkForReviewAndNext}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-line bg-wash px-2.5 text-xs font-semibold text-brand hover:bg-wash"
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
                className="flex min-h-10 items-center justify-center gap-1 rounded-lg border border-line px-2.5 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-45"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={handleSaveAndNext}
                className="flex min-h-10 items-center justify-center gap-1 rounded-lg bg-button px-3 text-xs font-semibold text-white hover:bg-hover"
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
          className={`${showQuestionPalette ? 'flex' : 'hidden'} min-w-0 flex-1 flex-col overflow-y-auto bg-paper md:flex md:w-72 md:flex-none lg:w-80`}
        >
          {/* Color-Coded Status Legend */}
          <div className="p-4 border-b border-line space-y-2 text-xs">
            <h4 className="text-xs font-semibold text-body mb-2">
              Question status
            </h4>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-mint-wash text-mint-ink font-bold flex items-center justify-center text-xs">
                  {statusCounts.answered}
                </span>
                <span className="text-body">Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-amber-wash text-amber-ink font-bold flex items-center justify-center text-xs">
                  {statusCounts.marked}
                </span>
                <span className="text-body">Marked for Review</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-line text-ink font-bold flex items-center justify-center text-[11px]">
                  {statusCounts.not_answered}
                </span>
                <span className="text-body">Not Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-canvas text-muted border border-line font-bold flex items-center justify-center text-[11px]">
                  {statusCounts.not_visited}
                </span>
                <span className="text-body">Not Visited</span>
              </div>
            </div>
          </div>

          {/* Question Grid Buttons */}
          <div className="flex-1 p-4">
            <div className="text-xs font-semibold text-body mb-3">
              Go to question
            </div>
            <div className="question-grid">
              {questions.map((q, idx) => {
                const qId = q.id ?? idx + 1;
                const status = questionStatus[qId] || 'not_visited';
                const isCurrent = idx === currentIndex;

                let colorClass = 'bg-canvas text-body border-line hover:border-line';
                if (status === 'answered') {
                  colorClass = 'bg-mint-wash text-mint-ink border-mint-edge';
                } else if (status === 'marked') {
                  colorClass = 'bg-amber-wash text-amber-ink border-amber-edge';
                } else if (status === 'not_answered') {
                  colorClass = 'bg-line text-ink border-line';
                } else if (status === 'not_visited') {
                  colorClass = 'bg-canvas text-muted border-line hover:bg-wash';
                }

                return (
                  <button
                    key={qId}
                    type="button"
                    onClick={() => goToQuestion(idx)}
                    aria-current={isCurrent ? 'step' : undefined}
                    aria-label={'Question ' + (idx + 1) + ', ' + status.replaceAll('_', ' ')}
                    className={`h-10 rounded-lg tabular-nums text-sm font-semibold border transition-colors flex items-center justify-center relative cursor-pointer ${colorClass} ${
                      isCurrent ? 'ring-2 ring-brand ring-offset-2 ring-offset-paper' : ''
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
          <div className="ui-panel w-full shadow-float p-4 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-wash text-brand rounded-xl border border-brand/20">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-ink text-base">Submit Examination?</h3>
                <p className="text-xs text-body">Review your attempt summary before final submission.</p>
              </div>
            </div>

            {/* Summary Grid */}
            <div className="grid gap-1 rounded-xl bg-canvas p-2 text-sm min-[430px]:grid-cols-2">
              <div className="flex items-center justify-between p-2 rounded bg-paper">
                <span className="text-body">Total Questions:</span>
                <strong className="text-ink font-mono">{totalQuestions}</strong>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-paper">
                <span className="text-mint-ink">Answered:</span>
                <strong className="text-mint-ink font-mono">{submittedAnswerCount}</strong>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-paper">
                <span className="text-error">Unanswered:</span>
                <strong className="text-error font-mono">{totalQuestions - submittedAnswerCount}</strong>
              </div>
              <div className="flex items-center justify-between p-2 rounded bg-paper">
                <span className="text-brand">Marked for Review:</span>
                <strong className="text-brand font-mono">{statusCounts.marked}</strong>
              </div>
            </div>

            <div className="text-xs text-amber-ink bg-amber-wash p-3 rounded-xl border border-amber-edge/20">
              Answers marked for review still count. You can’t change any answers after submission.
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                data-initial-focus
                onClick={() => setShowSubmitModal(false)}
                className="px-3 py-2 text-sm font-semibold text-brand hover:bg-canvas rounded-xl"
              >
                Resume Test
              </button>
              <button
                type="button"
                onClick={handleFinalSubmit}
                className="px-4 py-2.5 bg-button hover:bg-hover text-white text-sm font-semibold rounded-xl"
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
