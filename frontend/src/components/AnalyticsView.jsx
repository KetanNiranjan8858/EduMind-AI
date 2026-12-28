import ThemeToggle from './ThemeToggle';
import { examPrepPath, isExamPrepTrack } from '../data/examTracks';
import { chslPapers } from '../data/chsl/papers';
import QuestionImage from './QuestionImage';
import ReportQuestionButton from './examprep/ReportQuestionButton';
import PrepPerformanceAnalysis from './examprep/PrepPerformanceAnalysis';
import React, { useEffect, useState } from 'react';
import {
  Trophy,
  Target,
  Clock,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RotateCcw,
  ArrowLeft,
  Award,
  BarChart3,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Sparkles
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { calculateScore, formatTime, cleanQuestionStatement } from '../utils/helpers';

import { formatPace, questionSeconds } from '../utils/attemptMetrics';
import { studyQuestionKey } from '../utils/studyProgress';

export default function AnalyticsView({
  quiz,
  userAnswers = {},
  questionTimes = {},
  timeTakenSeconds = 0,
  saveFailed = false,
  onReturnToStudio,
  onRetakeExam,
  onReviewMistakes,
  timedOut = false,
  studyFeedback,
  prepPerformance,
  bookmarked = {},
  onToggleBookmark
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'correct' | 'incorrect' | 'unattempted'
  const [expandedId, setExpandedId] = useState(null);

  const stats = calculateScore(quiz?.questions || [], userAnswers, questionTimes);
  const seconds = questionSeconds({ quiz, questionTimes, timeTakenSeconds });
  const pace = seconds !== null && stats.totalQuestions ? Math.round(seconds / stats.totalQuestions) : null;
  const legacyPaper = chslPapers.find(paper => paper.legacyId === quiz?.id);
  const chslPractice = legacyPaper || quiz?.questions?.some(question => question.adaptedFrom);

  const isExamPrep =
    isExamPrepTrack(quiz?.track) ||
    Boolean(quiz?.subjectId) ||
    (quiz?.quizTitle && quiz.quizTitle.toLowerCase().includes('gate'));

  useEffect(() => {
    if (stats.overallPercentage >= 70 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 }
        });
      } catch (e) {
        // canvas-confetti fallback
      }
    }
  }, [stats.overallPercentage]);

  const filteredQuestions = stats.reviewBreakdown.filter((item) => {
    if (filter === 'correct') return item.isCorrect;
    if (filter === 'incorrect') return item.isAttempted && !item.isCorrect;
    if (filter === 'unattempted') return !item.isAttempted;
    return true;
  });

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col font-sans">
      {/* 1. Top Navigation Bar */}
      <header className="results-header">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="hidden w-10 h-10 shrink-0 rounded-xl bg-button text-white sm:flex items-center justify-center">
            <Trophy className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-ink flex flex-wrap items-center gap-2">
              <span>{quiz?.practice ? 'Practice results' : 'Exam results'}</span>
              {!quiz?.practice && (
                <span className="rounded-full border border-line bg-wash px-2 py-0.5 text-[11px] font-bold text-brand">
                  {quiz?.difficulty || 'Hard'}
                </span>
              )}
            </h1>
            <p className="text-xs text-body truncate max-w-md">
              Paper: {quiz?.quizTitle || quiz?.title || 'Custom Benchmark Assessment'}
            </p>
          </div>
        </div>

        <ThemeToggle />
        <div className="result-actions">
          {onReviewMistakes && (
            <button type="button" onClick={onReviewMistakes}
              className="rounded-xl border border-line bg-paper px-3.5 py-2 text-xs font-bold text-brand hover:bg-canvas">
              Review mistakes ({stats.incorrectCount + stats.unattemptedCount})
            </button>
          )}
          {onRetakeExam && (
            <button
              type="button"
              onClick={onRetakeExam}
              className="px-3.5 py-2 text-xs font-bold text-brand hover:bg-canvas bg-paper border border-line rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{quiz?.practice ? 'Redo practice' : 'Retake Exam'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReturnToStudio}
            className="px-4 py-2 text-xs font-bold text-white bg-button hover:bg-hover rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-white" />
            <span>{isExamPrep ? 'Return to Exam Prep' : 'Return to Studio'}</span>
          </button>
        </div>
      </header>

      {timedOut && (
        <p role="status" className="mx-auto mt-4 w-full max-w-5xl rounded-xl border border-line bg-paper px-4 py-3 text-sm">
          Time ran out. Your exam was submitted with the answers you entered.
        </p>
      )}
      {saveFailed && (
        <p role="alert" className="mx-auto mt-4 w-full max-w-5xl rounded-xl border border-amber-edge bg-amber-wash px-4 py-3 text-sm text-amber-ink">
          The server could not save this attempt. You can still review your results here.
        </p>
      )}

      {(studyFeedback?.recovered > 0 || quiz?.study?.subject || quiz?.weeklyChallenge) && (
        <section aria-label="Study progress" className="mx-auto mt-4 w-[calc(100%-1.5rem)] max-w-5xl space-y-1 rounded-xl border border-line bg-wash px-4 py-3 text-sm text-ink">
          {studyFeedback?.recovered > 0 && <p className="font-semibold">You got {studyFeedback.recovered} {studyFeedback.recovered === 1 ? 'question right that you missed' : 'questions right that you missed'} before.</p>}
          {quiz?.study?.subject && (
            <a className="inline-block font-semibold underline" href={examPrepPath(quiz.track, 'library') + '?subject=' + encodeURIComponent(quiz.study.subject)}>
              Read {quiz.study.subject} notes
            </a>
          )}
          {quiz?.weeklyChallenge && (studyFeedback?.previousBest == null ? (
            <p>Complete another weekly challenge to compare your scores.</p>
          ) : (
            <p>Previous weekly best <strong>{studyFeedback.previousBest}%</strong> · This challenge <strong>{stats.overallPercentage}%</strong></p>
          ))}
        </section>
      )}

      {/* 2. Main Content Area */}
      <div className="flex-1 max-w-5xl w-full mx-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
        {/* Score summary */}
        <div className="metric-strip score-summary grid grid-cols-2 lg:grid-cols-4">
          {/* Metric 1: Total Score */}
          <div className="space-y-1">
            <p className="text-xs font-semibold text-body">
              Total Score
            </p>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="score-value">
                {stats.earnedMarks}
              </span>
              <span className="text-sm font-semibold text-muted font-mono">
                / {stats.maximumMarks} marks
              </span>
            </div>
            <p className="text-[11px] text-brand font-semibold">
              {stats.overallPercentage}% overall score
            </p>
          </div>

          {/* Metric 2: Accuracy */}
          <div className="space-y-1">
            <p className="text-xs font-semibold text-body">
              Strict Accuracy
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="score-value text-brand">
                {stats.attemptedCount ? stats.accuracyPercentage + '%' : '—'}
              </span>
            </div>
            <progress className="study-bar" aria-label="Accuracy" max={100} value={stats.accuracyPercentage} />
            <p className="text-xs text-body">
              Based on {stats.attemptedCount} attempted
            </p>
          </div>

          {/* Metric 3: Attempted Count */}
          <div className="space-y-1">
            <p className="text-xs font-semibold text-body">
              Attempted Questions
            </p>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="score-value">
                {stats.attemptedCount}
              </span>
              <span className="text-sm font-semibold text-muted font-mono">
                / {stats.totalQuestions}
              </span>
            </div>
            <p className="text-xs text-body">
              {stats.unattemptedCount} skipped questions
            </p>
          </div>

          {/* Metric 4: Average Time */}
          <div className="space-y-1">
            <p className="text-xs font-semibold text-body">
              Avg. Time / Question
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="score-value text-brand">
                {formatPace(pace)}
              </span>
            </div>
            <p className="text-xs text-body">
              {quiz?.practice ? 'Time on questions' : 'Total duration'} {seconds === null ? '—' : formatTime(seconds)}
            </p>
          </div>
        </div>

        {prepPerformance && <PrepPerformanceAnalysis analysis={prepPerformance} />}

        {/* Detailed Question Review Section */}
        <div className="ui-panel p-3 sm:p-6 space-y-4">
          {/* Section Header & Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
            <div>
              <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
                <span>Question review</span>
              </h2>
              <p className="text-xs text-muted mt-0.5">
                {chslPractice
                  ? 'View each adapted question’s answer, explanation and source shift.'
                  : 'Compare your answers with the key and read each solution.'}
              </p>
            </div>

            {/* Filter Pills */}
            <div className="review-filters">
              <button
                type="button"
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
                className={`px-3 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  filter === 'all'
                    ? 'bg-button text-white'
                    : 'text-muted hover:text-ink'
                }`}
              >
                All ({stats.totalQuestions})
              </button>
              <button
                type="button"
                aria-pressed={filter === 'correct'}
                onClick={() => setFilter('correct')}
                className={`px-3 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  filter === 'correct'
                    ? 'bg-emerald-700 text-white'
                    : 'text-mint-ink hover:text-mint-ink'
                }`}
              >
                Correct ({stats.correctCount})
              </button>
              <button
                type="button"
                aria-pressed={filter === 'incorrect'}
                onClick={() => setFilter('incorrect')}
                className={`px-3 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  filter === 'incorrect'
                    ? 'bg-rose text-white'
                    : 'text-error hover:text-error'
                }`}
              >
                Incorrect ({stats.incorrectCount})
              </button>
              <button
                type="button"
                aria-pressed={filter === 'unattempted'}
                onClick={() => setFilter('unattempted')}
                className={`px-3 py-2 rounded-lg font-semibold transition-colors cursor-pointer ${
                  filter === 'unattempted'
                    ? 'bg-button text-white'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Skipped ({stats.unattemptedCount})
              </button>
            </div>
          </div>

          {/* Question Cards List */}
          <div className="divide-y divide-line">
            {filteredQuestions.map((item) => {
              const isExpanded = expandedId === item.questionId;
              const question = quiz.questions[item.questionNumber - 1];
              const source = question.adaptedFrom || (legacyPaper && question.pyqPaper);
              const archive = isExpanded && source && chslPapers.find(item => item.year === source.year);
              const shiftLink = archive && archive.dates.find(date => date.day === source.day)?.links.find(link => link.shift === source.shift);
              const saved = Boolean(bookmarked[studyQuestionKey(question)]?.bookmarked);
              return (
                <div
                  key={item.questionId}
                  className="review-row space-y-3"
                >
                  {/* Question header row */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="w-7 h-7 rounded-lg bg-paper border border-line font-mono text-xs font-extrabold flex items-center justify-center text-brand shrink-0">
                        Q{item.questionNumber}
                      </span>

                      {/* Result Tag */}
                      {item.isCorrect ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-mint-wash text-mint-ink border border-mint-edge flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-mint-ink" />
                          <span>Correct</span>
                        </span>
                      ) : item.isAttempted ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-error-wash text-error border border-error-edge flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5 text-error" />
                          <span>Incorrect</span>
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-paper text-muted border border-line flex items-center gap-1">
                          <HelpCircle className="w-3.5 h-3.5" />
                          <span>Unattempted</span>
                        </span>
                      )}

                      <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-mono">
                        {item.marksEarned} / {item.marks} marks
                      </span>
                      {/* Time Spent Tracker */}
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-paper text-muted border border-line flex items-center gap-1">
                        <Clock className="w-3 h-3 text-brand" />
                        <span>Time spent: {item.timeSpent}s</span>
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {onToggleBookmark && (
                        <button type="button" aria-label={'Bookmark question ' + item.questionNumber} aria-pressed={saved}
                          onClick={() => onToggleBookmark(question)} className="rounded-lg border border-line p-2 text-brand hover:bg-paper">
                          <Bookmark className={'h-4 w-4 ' + (saved ? 'fill-current' : '')} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : item.questionId)}
                        className="min-h-10 text-sm text-brand font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>{isExpanded ? 'Hide answer' : 'View answer'}</span>
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Question Statement */}
                  <p className="text-base font-semibold text-ink leading-relaxed whitespace-pre-wrap">
                    {cleanQuestionStatement(item.questionText, quiz?.sourceFiles)}
                  </p>
                  <QuestionImage url={item.imageUrl} />

                  {/* Options List */}
                  {isExamPrep && <ReportQuestionButton question={question} />}
                  {isExpanded && item.specialKey && item.type !== 'NAT' &&
                    <p className="text-sm font-semibold">Official key · {item.correctAnswer}</p>}
                  {isExpanded && item.type === 'NAT' && (
                    <dl className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-paper p-3 text-xs">
                      <div><dt className="text-body">Your answer</dt><dd className="font-semibold">{item.userAnswer ?? 'Skipped'}</dd></div>
                      <div><dt className="text-body">Accepted answer</dt><dd className="font-semibold">{item.correctAnswer}</dd></div>
                    </dl>
                  )}
                  {isExpanded && item.type !== 'NAT' && <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {item.options.map((opt) => {
                      const isCorrectOpt = item.correctKeys.includes(opt.key);
                      const isUserSelected = item.selectedKeys.includes(opt.key);

                      let optClass = 'bg-paper border-line text-ink';
                      let badge = null;

                      if (isCorrectOpt) {
                        optClass = 'bg-mint-wash border-mint-edge text-mint-ink font-semibold';
                        badge = (
                          <span className="text-xs font-semibold text-mint-ink">
                            ✓ Correct answer
                          </span>
                        );
                      } else if (isUserSelected && !item.isCorrect) {
                        optClass = 'bg-error-wash border-error-edge text-error font-semibold';
                        badge = (
                          <span className="text-xs font-semibold text-error">
                            ✗ Your Answer
                          </span>
                        );
                      }

                      return (
                        <div
                          key={opt.key}
                          className={`review-choice ${optClass}`}
                        >
                          <span className="w-6 h-6 rounded-lg bg-canvas border border-line font-mono font-bold flex items-center justify-center shrink-0 text-brand">
                            {opt.key}
                          </span>
                          <span className="min-w-0 flex-1 break-words leading-snug">{opt.text}</span>
                          {badge}
                          {isCorrectOpt && isUserSelected && <span className="text-[11px] font-semibold">Selected</span>}
                        </div>
                      );
                    })}
                  </div>}

                  {/* Detailed Explanation */}
                  {isExpanded && item.explanation && (
                    <div className="mt-2 p-4 rounded-xl bg-canvas space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-brand uppercase tracking-wider">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Step-by-Step Derivation & Solution:</span>
                      </div>
                      <p className="text-sm text-body leading-relaxed whitespace-pre-wrap">
                        {item.explanation}
                      </p>
                      {shiftLink && <a href={shiftLink.url} target="_blank" rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline">
                        Open shift paper on {archive.provider} (new tab)
                      </a>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
