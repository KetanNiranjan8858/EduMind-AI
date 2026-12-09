const dayMs = 86_400_000;

export function attemptedBankIds(runs = []) {
  return [...new Set(runs.flatMap(run => run.outcomes.flatMap(question =>
    question.result !== 'skipped' && question.key.startsWith('bank:') ? [question.key.slice(5)] : [])))];
}

export function recordDailyActivity(progress, quiz, id, attempted, correct, now) {
  const existing = (progress.dailyRuns || []).filter(run => run.id !== id && run.completedAt >= now - 34 * dayMs);
  return attempted > 0 ? [{ id, attempted, correct, examId: quiz.track, completedAt: now, practice: Boolean(quiz.practice) }, ...existing] : existing;
}

function scoreFromOutcomes(run) {
  return {
    id: run.id,
    completedAt: run.completedAt,
    examId: run.examId,
    attempted: run.outcomes.filter(question => question.result !== 'skipped').length,
    correct: run.outcomes.filter(question => question.result === 'correct').length,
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
        correct: validCorrect(run) ? run.correct : previous.correct };
    })
    .filter(run => {
      const stored = saved.get(run.id);
      return !stored || (stored.attempted === run.attempted && (
        (!validCorrect(stored) && validCorrect(run)) || (!stored.examId && Boolean(run.examId)) ||
        (!stored.questionIds?.length && Boolean(run.questionIds?.length))
      ));
    });
}

function activityEvents(attempts, activity, progress) {
  const events = new Map();
  function add(id, run) {
    const stored = events.get(id);
    if (!stored) events.set(id, run);
    else if (!validCorrect(stored) && stored.attempted === run.attempted && validCorrect(run)) {
      events.set(id, { ...stored, correct: run.correct });
    }
  }

  for (const attempt of attempts) {
    add(attempt.quiz?.sessionId || attempt.id, {
      attempted: Number(attempt.attempted_count ?? attempt.attemptedCount) || 0,
      correct: attempt.correct_count ?? attempt.correctCount,
      completedAt: attempt.submitted_at || attempt.submittedAt
    });
  }
  for (const run of activity) add(run.id, run);
  for (const run of progress.dailyRuns || []) add(run.id, run);
  for (const run of progress.topicRuns || []) add(run.id, scoreFromOutcomes(run));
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

function activityByDay(events, length, now) {
  const days = Array.from({ length }, (_, index) => {
    const date = new Date(now);
    date.setDate(date.getDate() - (length - 1 - index));
    return { date, attempted: 0, correct: 0, unscored: 0 };
  });
  const byDate = new Map(days.map(day => [keyForDate(day.date), day]));
  for (const event of events) {
    const day = byDate.get(keyForDate(new Date(event.completedAt)));
    if (!day) continue;
    const attempted = Number(event.attempted) || 0;
    day.attempted += attempted;
    if (validCorrect(event)) day.correct += event.correct;
    else day.unscored += attempted;
  }
  return days.map(day => ({
    date: day.date, attempted: day.attempted,
    wrong: day.unscored ? null : day.attempted - day.correct,
    accuracy: day.attempted > 0 && !day.unscored ? (day.correct / day.attempted) * 100 : null
  }));
}

export function overviewQuestionActivity(attempts, activity, progress, now = new Date()) {
  const events = [...activityEvents(attempts, activity, progress)];
  const days = activityByDay(events, 7, now);
  const activeDates = new Set(events.filter(event => event.attempted > 0)
    .map(event => keyForDate(new Date(event.completedAt))));
  const date = new Date(now);
  if (!activeDates.has(keyForDate(date))) date.setDate(date.getDate() - 1);
  let streak = 0;
  while (activeDates.has(keyForDate(date))) {
    streak++;
    date.setDate(date.getDate() - 1);
  }
  return {
    days,
    today: days.at(-1),
    streak,
    total: events.reduce((sum, event) => sum + (Number(event.attempted) || 0), 0),
    weekTotal: days.reduce((sum, day) => sum + day.attempted, 0)
  };
}
