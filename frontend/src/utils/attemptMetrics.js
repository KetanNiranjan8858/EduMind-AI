import { gradeAttempt, hasResponse } from '../../../backend/src/utils/examScoring.js';

export function count(value) {
  if (typeof value === 'string' && value.trim()) value = Number(value);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

// Timed papers run continuously. Quick Practice stops each clock at Check/Skip,
// so the time spent reading explanations between questions never enters the mean.
export function questionSeconds({ quiz, questionTimes, timeTakenSeconds, time_taken_seconds }) {
  const elapsed = count(time_taken_seconds ?? timeTakenSeconds);
  if (!quiz?.practice && elapsed) return elapsed;
  if (!questionTimes) return null;
  const times = quiz?.questions?.length
    ? quiz.questions.map((q, index) => questionTimes[q.id ?? index + 1])
    : Object.values(questionTimes);
  const recorded = times.map(count).filter(value => value !== null);
  if (quiz?.practice && recorded.length !== times.length) return null;
  return recorded.length ? recorded.reduce((total, seconds) => total + seconds, 0) : null;
}

export function formatPace(seconds) {
  if (seconds == null) return '—';
  if (seconds < 60) return seconds + 's';
  return Math.floor(seconds / 60) + 'm ' + String(seconds % 60).padStart(2, '0') + 's';
}

// History objects are immutable. A dashboard can request the same paper for
// progress, streaks and charts, so grade each snapshot only once.
const historyMetrics = new WeakMap();

// History and profile use different column names. Prefer a complete saved
// paper and its submitted responses over potentially stale summary columns.
export function paperActivity(attempt) {
  if (historyMetrics.has(attempt)) return historyMetrics.get(attempt);
  const { quiz, userAnswers } = attempt;
  const questions = quiz?.questions;
  const total = questions?.length || count(attempt.total_questions ?? attempt.totalQuestions);
  let attempted = count(attempt.attempted_count ?? attempt.attemptedCount);
  let correct = count(attempt.correct_count ?? attempt.correctCount);
  const wrong = count(attempt.incorrect_count ?? attempt.incorrectCount);
  const hasAnswers = userAnswers && typeof userAnswers === 'object' && questions?.length &&
    (Object.keys(userAnswers).length || !attempted);
  if (hasAnswers && questions.every(q => String(q.correctAnswer ?? q.answer ?? '').trim())) {
    const stats = gradeAttempt(questions, userAnswers);
    attempted = stats.attemptedCount;
    correct = stats.correctCount;
  } else {
    if (hasAnswers) attempted = questions.filter((q, index) => hasResponse(userAnswers[q.id ?? index + 1])).length;
    if (attempted === null && correct !== null && wrong !== null) attempted = correct + wrong;
    if (correct === null && wrong !== null && attempted !== null && wrong <= attempted) correct = attempted - wrong;
  }
  const seconds = questionSeconds(attempt);
  const event = {
    id: quiz?.sessionId || attempt.id,
    completedAt: attempt.submitted_at || attempt.submittedAt,
    attempted: attempted ?? 0,
    correct,
    skipped: total !== null && attempted !== null && total >= attempted ? total - attempted : null,
    questionSeconds: seconds,
    mockDuration: quiz?.practice ? null : seconds
  };
  historyMetrics.set(attempt, event);
  return event;
}
