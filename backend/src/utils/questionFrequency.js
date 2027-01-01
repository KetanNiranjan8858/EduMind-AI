import { hasResponse } from './examScoring.js';

// Both the browser and API may know the same session. Count each answered
// question once per session, including wrong answers and numerical zero.
export function questionFrequency({ attempts = [], practice = [], runs = [], generated = [], recentIds = [] }) {
  const sessions = new Map();
  function record(session, id) {
    if (typeof id !== 'string' || !id) return;
    if (!sessions.has(session)) sessions.set(session, new Set());
    sessions.get(session).add(id);
  }
  for (const { quiz, userAnswers, id } of attempts) {
    if (!Array.isArray(quiz?.questions)) continue;
    quiz.questions.forEach((question, index) => {
      if (hasResponse(userAnswers?.[question.id ?? index + 1])) {
        record(quiz.sessionId || id || quiz, question.dbQuestionId ?? question.id);
      }
    });
  }
  for (const run of practice) {
    for (const id of run.questionIds || []) record(run.id || run, id);
  }
  for (const run of runs) {
    for (const item of run.outcomes || []) {
      if (item.result !== 'skipped' && item.key?.startsWith('bank:')) record(run.id || run, item.key.slice(5));
    }
  }
  const answered = new Map();
  const issued = new Map();
  for (const ids of sessions.values()) {
    for (const id of ids) answered.set(id, (answered.get(id) || 0) + 1);
  }
  // Legacy clients send a distinct list that overlaps with stored sessions.
  for (const id of recentIds) if (!answered.has(id)) answered.set(id, 1);
  for (const ids of generated) {
    for (const id of new Set(ids)) issued.set(id, (issued.get(id) || 0) + 1);
  }
  return { answered, issued };
}

// Input order breaks exact ties, preserving a shuffle or adaptive topic weighting.
export function leastUsedFirst(questions, frequency) {
  if (!frequency) return questions;
  const { answered, issued } = frequency;
  return [...questions].sort((a, b) => {
    const left = a.dbQuestionId ?? a.id;
    const right = b.dbQuestionId ?? b.id;
    return (answered.get(left) || 0) - (answered.get(right) || 0) ||
      (issued.get(left) || 0) - (issued.get(right) || 0);
  });
}
