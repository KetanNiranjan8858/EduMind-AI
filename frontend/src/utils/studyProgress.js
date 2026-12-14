import { calculateScore } from './helpers.js';

const dayMs = 24 * 60 * 60 * 1000;

const topicRunLimit = 20;

export const emptyStudyProgress = { review: {}, subjects: {}, weekly: {}, topicRuns: [] };

export function studyQuestionKey(question) {
  const bankId = question.dbQuestionId ?? (typeof question.id === 'string' ? question.id : null);
  return bankId == null ? 'text:' + question.subjectId + ':' + question.question : 'bank:' + bankId;
}

export function loadStudyProgress(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (!data || typeof data !== 'object') return emptyStudyProgress;
    const entries = value => Object.entries(value || {}).filter(([, item]) => item && typeof item === 'object');
    const list = value => Array.isArray(value) ? value : [];
    return {
      review: Object.fromEntries(entries(data.review).filter(([, item]) => item.question && typeof item.question === 'object')),
      subjects: Object.fromEntries(entries(data.subjects)),
      weekly: Object.fromEntries(Object.entries(data.weekly || {}).filter(([, score]) => Number.isFinite(score))),
      topicRuns: list(data.topicRuns).filter(run => Array.isArray(run?.outcomes) && run.outcomes.every(item =>
        typeof item?.key === 'string' && ['correct', 'wrong', 'skipped'].includes(item.result))),
      dailyRuns: list(data.dailyRuns).filter(run => run?.id && Number.isInteger(run.attempted)),
      papers: list(data.papers).filter(paper => paper?.id && Array.isArray(paper.questions) && paper.questions.every(Boolean))
    };
  } catch {
    return emptyStudyProgress;
  }
}

export function updateBookmark(progress, question, now = Date.now()) {
  const key = studyQuestionKey(question);
  const review = { ...progress.review };
  const previous = review[key];
  if (previous?.bookmarked && !previous.scheduled) delete review[key];
  else review[key] = { ...previous, question, dueAt: previous?.dueAt ?? now, bookmarked: !previous?.bookmarked };
  return { ...progress, review };
}

function topicRun(data, id, completedAt, breakdown) {
  const { quiz, userAnswers } = data;
  if (!quiz?.questions?.length) return null;
  const answers = breakdown ?? calculateScore(quiz.questions, userAnswers).reviewBreakdown;
  const outcomes = answers.map((answer, index) => {
    const question = quiz.questions[index];
    return {
      key: studyQuestionKey(question),
      subjectId: question.subjectId || quiz.subjectId,
      subjectName: question.subjectName,
      topic: question.topic,
      result: answer.isCorrect ? 'correct' : answer.isAttempted ? 'wrong' : 'skipped'
    };
  });
  return { id, completedAt, examId: data.quiz?.track, outcomes };
}

function cleanTopic(topic) {
  return typeof topic === 'string' ? topic.trim().replace(/\s+/g, ' ') : '';
}

export function questionTopicKey(subjectId, topic) {
  const name = cleanTopic(topic);
  return subjectId && name ? JSON.stringify([subjectId, name.toLowerCase()]) : null;
}

export function summarizeTopicMistakes(attempts, localRuns, latestResult, questions) {
  const bank = new Map(questions.map(question => [studyQuestionKey(question), question]));
  const runs = new Map();
  for (const attempt of attempts.slice(0, topicRunLimit)) {
    const id = attempt.quiz?.sessionId || attempt.id;
    const run = topicRun(attempt, id, Date.parse(attempt.submitted_at) || 0);
    if (run) runs.set(id, run);
  }
  for (const run of localRuns ?? []) {
    if (!runs.has(run.id)) runs.set(run.id, run);
  }

  if (latestResult) {
    const knownId = latestResult.quiz?.sessionId || latestResult.topicRunId;
    const id = knownId || 'legacy-latest';
    if (!runs.has(id) && (knownId || latestResult.quiz?.practice || !attempts.length)) {
      const run = topicRun(latestResult, id, latestResult.topicCompletedAt || 0);
      if (run) runs.set(id, run);
    }
  }

  const recent = [...runs.values()].sort((a, b) => b.completedAt - a.completedAt).slice(0, topicRunLimit);
  const totals = new Map();
  const reviewedQuestions = new Set();
  for (const run of recent) {
    for (const outcome of run.outcomes) {
      const question = bank.get(outcome.key);
      const subjectId = question?.subjectId || outcome.subjectId;
      const topic = cleanTopic(question?.topic) || cleanTopic(outcome.topic);
      const key = questionTopicKey(subjectId, topic);
      if (!key || /\b(?:19|20)\d{2}\b.*\bPYQ\b/i.test(topic) || reviewedQuestions.has(outcome.key)) continue;
      reviewedQuestions.add(outcome.key);
      const total = totals.get(key) ?? {
        key, topic, subjectId, subjectName: question?.subjectName || outcome.subjectName,
        wrong: 0, skipped: 0, correct: 0, missedKeys: []
      };
      total[outcome.result]++;
      if (outcome.result !== 'correct') total.missedKeys.push(outcome.key);
      totals.set(key, total);
    }
  }

  const priority = ({ wrong, skipped, correct }) => (wrong + skipped * .5) / (wrong + skipped + correct + 2);
  return [...totals.values()]
    .filter(topic => topic.wrong || topic.skipped)
    .sort((a, b) => priority(b) - priority(a) || b.wrong - a.wrong || a.topic.localeCompare(b.topic));
}

export function recordStudyResult(progress, data, countSubjectPractice, now = Date.now()) {
  const { quiz, userAnswers } = data;
  const stats = calculateScore(quiz.questions, userAnswers);
  const review = { ...progress.review };
  const subjects = { ...progress.subjects };
  const weekly = { ...progress.weekly };
  const retryKeys = new Set(quiz.study?.retryKeys);
  let recovered = 0;

  stats.reviewBreakdown.forEach((item, index) => {
    const question = quiz.questions[index];
    const key = studyQuestionKey(question);
    const previous = review[key];
    if (item.isCorrect && (retryKeys.has(key) || previous?.missed)) recovered++;
    if (!item.isCorrect || previous) {
      const consecutive = item.isCorrect ? (previous?.consecutive ?? 0) + 1 : 0;
      const delay = item.isCorrect ? [3, 7, 14, 30][Math.min(consecutive - 1, 3)] : 1;
      review[key] = {
        question: { ...question, examId: quiz.track || question.examId },
        bookmarked: Boolean(previous?.bookmarked),
        scheduled: true,
        missed: !item.isCorrect,
        consecutive,
        dueAt: now + delay * dayMs
      };
    }
    if (countSubjectPractice && item.isAttempted && question.subjectId) {
      const current = subjects[question.subjectId] ?? { attempted: 0, correct: 0 };
      subjects[question.subjectId] = {
        attempted: current.attempted + 1, correct: current.correct + Number(item.isCorrect)
      };
    }
  });

  const week = quiz.weeklyChallenge?.week;
  if (week) {
    const key = quiz.track && quiz.track !== 'gate_cs' ? quiz.track + ':' + week : week;
    weekly[key] = Math.max(weekly[key] ?? 0, stats.overallPercentage);
  }

  const run = topicRun(data, quiz.sessionId || data.topicRunId, now, stats.reviewBreakdown);
  const existingRuns = progress.topicRuns ?? [];
  const topicRuns = run
    ? [run, ...existingRuns.filter(previous => previous.id !== run.id)].slice(0, topicRunLimit)
    : existingRuns;
  return {
    progress: { review, subjects, weekly, topicRuns },
    recovered,
    attemptedCount: stats.attemptedCount,
    correctCount: stats.correctCount
  };
}

export function pickPracticeQuestions(pool, count = 5) {
  const shuffled = [...pool];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled.slice(0, count);
}

export function weeklyScores(progress, examId) {
  const prefix = examId + ':';
  return Object.fromEntries(Object.entries(progress.weekly).flatMap(([key, score]) => {
    if (examId && examId !== 'gate_cs') return key.startsWith(prefix) ? [[key.slice(prefix.length), score]] : [];
    return key.includes(':') ? [] : [[key, score]];
  }));
}

export function previousWeeklyBest(week, local, history) {
  const earlier = Object.entries(local).filter(([key]) => key < week).map(([, score]) => score);
  for (const attempt of history) {
    const attemptWeek = attempt.quiz?.weeklyChallenge?.week;
    if (attemptWeek && attemptWeek < week) earlier.push(Number(attempt.overall_percentage) || 0);
  }
  return earlier.length ? Math.max(...earlier) : null;
}
