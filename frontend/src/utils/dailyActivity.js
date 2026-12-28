import { hasResponse } from '../../../backend/src/utils/examScoring.js';
import { count, paperActivity, questionSeconds } from './attemptMetrics.js';

const dayMs = 86_400_000;

export function attemptedBankIds(runs = []) {
  return [...new Set(runs.flatMap(run => run.outcomes.flatMap(question =>
    question.result !== 'skipped' && question.key.startsWith('bank:') ? [question.key.slice(5)] : [])))];
}

export function recordDailyActivity(progress, result, attempted, correct) {
  const { quiz, topicRunId: id, topicCompletedAt: now, userAnswers } = result;
  const existing = (progress.dailyRuns || []).filter(run => run.id !== id && run.completedAt >= now - 34 * dayMs);
  if (!quiz.questions.length) return existing;
  const run = {
    id, attempted, correct, skipped: quiz.questions.length - attempted, questionSeconds: questionSeconds(result),
    examId: quiz.track, completedAt: now, practice: Boolean(quiz.practice)
  };
  if (quiz.practice && userAnswers) {
    const answers = Object.fromEntries(quiz.questions.flatMap((question, index) => {
      const id = question.dbQuestionId ?? (typeof question.id === 'string' ? question.id : null);
      const value = userAnswers[question.id ?? index + 1];
      return id && hasResponse(value) ? [[id, value]] : [];
    }));
    if (Object.keys(answers).length) Object.assign(run, { answers, questionIds: Object.keys(answers) });
  }
  return [run, ...existing];
}

// Previous versions only kept timers in the most recent result. Recover
// that exact session when it can be identified, including an all-skip run.
export function restorePracticeDetails(progress, latestResults, now = Date.now()) {
  let dailyRuns = progress.dailyRuns || [];
  for (const result of latestResults) {
    if (!result?.quiz?.practice || !result.topicRunId || !result.quiz.questions?.length ||
      !result.userAnswers || !(result.topicCompletedAt >= now - 34 * dayMs)) continue;
    const previous = dailyRuns.find(run => run.id === result.topicRunId);
    if (previous && previous.skipped != null && previous.questionSeconds != null) continue;
    const event = paperActivity(result);
    if (event.correct === null || (previous && previous.attempted !== event.attempted)) continue;
    const [restored] = recordDailyActivity({}, result, event.attempted, event.correct);
    dailyRuns = [restored, ...dailyRuns.filter(run => run.id !== result.topicRunId)];
  }
  return { ...progress, dailyRuns };
}

function scoreFromOutcomes(run) {
  return {
    id: run.id,
    completedAt: run.completedAt,
    examId: run.examId,
    attempted: run.outcomes.filter(question => question.result !== 'skipped').length,
    correct: run.outcomes.filter(question => question.result === 'correct').length,
    skipped: run.outcomes.filter(question => question.result === 'skipped').length,
    questionIds: attemptedBankIds([run])
  };
}

function validCorrect(run) {
  return Number.isInteger(run.correct) && run.correct >= 0 && run.correct <= run.attempted;
}

export function practiceRunsToSync(activity, progress, now = Date.now()) {
  const saved = new Map(activity.map(run => [run.id, run]));
  const previousScores = new Map((progress.topicRuns || []).map(run => [run.id, scoreFromOutcomes(run)]));
  return (progress.dailyRuns || []).filter(run => run.practice && run.completedAt >= now - 34 * dayMs)
    .map(run => {
      const previous = previousScores.get(run.id);
      if (previous?.attempted !== run.attempted) return run;
      return { ...run, examId: run.examId || previous.examId, questionIds: previous.questionIds,
        skipped: run.skipped ?? previous.skipped,
        correct: validCorrect(run) ? run.correct : previous.correct };
    })
    .filter(run => {
      const stored = saved.get(run.id);
      return !stored || (stored.attempted === run.attempted && (
        (!validCorrect(stored) && validCorrect(run)) || (!stored.examId && Boolean(run.examId)) ||
        (!stored.questionIds?.length && Boolean(run.questionIds?.length)) ||
        (stored.skipped == null && run.skipped != null) ||
        (stored.questionSeconds == null && run.questionSeconds != null && run.skipped != null)
      ));
    });
}

// A synced row, a local daily entry and a topic review can describe the
// same submission. Fill missing details without counting the session twice.
function activityEvents(attempts, activity, progress) {
  const events = new Map();
  function add(run) {
    const id = run.id ?? run;
    const stored = events.get(id);
    const attempted = count(run.attempted);
    if (attempted === null) return;
    const correct = count(run.correct);
    const skipped = count(run.skipped);
    const seconds = count(run.questionSeconds);
    if (!stored) {
      events.set(id, { ...run, attempted, correct, skipped, questionSeconds: seconds });
    } else if (stored.attempted === attempted) {
      if (!validCorrect(stored) && correct !== null && correct <= attempted) stored.correct = correct;
      stored.skipped ??= skipped;
      stored.questionSeconds ??= seconds;
      stored.completedAt ??= run.completedAt;
    }
  }

  for (const attempt of attempts) add(paperActivity(attempt));
  for (const run of activity) add(run);
  for (const run of progress.dailyRuns || []) {
    add(run.practice === false ? { ...run, mockDuration: count(run.questionSeconds) } : run);
  }
  for (const run of progress.topicRuns || []) add(scoreFromOutcomes(run));
  return events.values();
}

export function todaysQuestionActivity(attempts, activity, progress = {}, now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  let attempted = 0;
  let correct = 0;
  let unscored = 0;
  for (const event of activityEvents(attempts, activity, progress)) {
    const completed = new Date(event.completedAt);
    if (completed >= start && completed < end) {
      const count = Number(event.attempted) || 0;
      attempted += count;
      if (validCorrect(event)) correct += event.correct;
      else unscored += count;
    }
  }
  return { attempted, accuracy: attempted && !unscored ? Math.round(100 * correct / attempted) : null };
}

export function last30DaysActivity(attempts, activity, progress = {}, now = new Date()) {
  return activityByDay(activityEvents(attempts, activity, progress), 30, now);
}

const keyForDate = date => date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

function dailyTotals(events) {
  const byDate = new Map();
  for (const event of events) {
    const date = new Date(event.completedAt);
    const attempted = Number(event.attempted) || 0;
    if (!event.completedAt || Number.isNaN(date.getTime()) || attempted < 1) continue;
    const key = keyForDate(date);
    const day = byDate.get(key) || { date, attempted: 0, correct: 0, unscored: 0 };
    day.attempted += attempted;
    if (validCorrect(event)) day.correct += event.correct;
    else day.unscored += attempted;
    byDate.set(key, day);
  }
  return byDate;
}

function dayActivity(date, { attempted = 0, correct = 0, unscored = 0 } = {}) {
  return { date, attempted, wrong: unscored ? null : attempted - correct,
    accuracy: attempted > 0 && !unscored ? (correct / attempted) * 100 : null };
}

function activityByDay(events, length, now) {
  const totals = dailyTotals(events);
  return Array.from({ length }, (_, index) => {
    const date = new Date(now);
    date.setDate(date.getDate() - (length - 1 - index));
    return dayActivity(date, totals.get(keyForDate(date)));
  });
}

function streakForDates(activeDates, now) {
  const date = new Date(now);
  if (!activeDates.has(keyForDate(date))) date.setDate(date.getDate() - 1);
  let streak = 0;
  while (activeDates.has(keyForDate(date))) {
    streak++;
    date.setDate(date.getDate() - 1);
  }
  return streak;
}

export function currentQuestionStreak(attempts, activity, progress, now = new Date()) {
  return streakForDates(dailyTotals(activityEvents(attempts, activity, progress)), now);
}

export function yearlyQuestionActivity(attempts, activity, progress, now = new Date()) {
  const totals = dailyTotals(activityEvents(attempts, activity, progress));
  const today = keyForDate(now);
  const years = new Set([now.getFullYear()]);
  for (const [key, { date }] of totals) {
    if (key <= today) years.add(date.getFullYear());
  }
  return {
    years: [...years].sort((a, b) => b - a),
    streak: streakForDates(totals, now),
    daysForYear(year) {
      const days = [];
      const date = new Date(year, 0, 1, 12);
      for (; date.getFullYear() === year; date.setDate(date.getDate() + 1)) {
        const key = keyForDate(date);
        days.push({ ...dayActivity(new Date(date), key <= today ? totals.get(key) : undefined), future: key > today });
      }
      return days;
    }
  };
}

export function overviewQuestionActivity(attempts, activity, progress, now = new Date()) {
  const events = [...activityEvents(attempts, activity, progress)];
  const days = activityByDay(events, 7, now);
  return {
    days,
    today: days.at(-1),
    total: events.reduce((sum, event) => sum + (Number(event.attempted) || 0), 0),
    weekTotal: days.reduce((sum, day) => sum + day.attempted, 0)
  };
}

export function questionProgressTotals(attempts = [], activity = [], progress = {}) {
  let attempted = 0;
  let correct = 0;
  let scored = 0;
  let skipped = 0;
  let missingSkips = 0;
  let timedQuestions = 0;
  let seconds = 0;
  let timedMocks = 0;
  let mockSeconds = 0;
  for (const event of activityEvents(attempts, activity, progress)) {
    attempted += event.attempted;
    if (event.skipped === null) missingSkips++;
    else skipped += event.skipped;
    if (validCorrect(event)) {
      scored += event.attempted;
      correct += event.correct;
    }
    // Weight by the number of questions. Never treat an untimed session
    // or a legacy row with an unknown paper size as a zero-second paper.
    if (event.questionSeconds !== null && event.skipped !== null && event.attempted + event.skipped > 0) {
      timedQuestions += event.attempted + event.skipped;
      seconds += event.questionSeconds;
    }
    if (event.mockDuration != null) {
      timedMocks++;
      mockSeconds += event.mockDuration;
    }
  }
  return {
    attempted, correct, wrong: scored - correct, unscored: attempted - scored, skipped, missingSkips,
    accuracy: scored ? Math.round(correct * 100 / scored) : null,
    timedQuestions, seconds,
    averageQuestionSeconds: timedQuestions ? Math.round(seconds / timedQuestions) : null,
    averageMockSeconds: timedMocks ? Math.round(mockSeconds / timedMocks) : null
  };
}
