import { calculateScore } from './helpers.js';

export function questionCoverage(questions, attempts, practiceActivity, runs, recorded) {
  const outcomes = new Map(recorded.map(({ id, correct }) => [id, correct]));
  for (const attempt of attempts) {
    const items = attempt.quiz?.questions || [];
    calculateScore(items, attempt.userAnswers).reviewBreakdown.forEach((answer, index) => {
      const question = items[index];
      const id = question.dbQuestionId ?? question.id;
      if (answer.isAttempted && !outcomes.has(id)) outcomes.set(id, answer.isCorrect);
    });
  }
  for (const run of runs) {
    for (const answer of run.outcomes) {
      if (answer.result === 'skipped' || !answer.key.startsWith('bank:')) continue;
      const id = answer.key.slice(5);
      if (!outcomes.has(id)) outcomes.set(id, answer.result === 'correct');
    }
  }
  for (const run of practiceActivity) {
    for (const id of run.questionIds || []) if (!outcomes.has(id)) outcomes.set(id, null);
  }

  const subjects = new Map();
  let covered = 0;
  for (const question of questions) {
    const row = subjects.get(question.subjectId) ?? {
      id: question.subjectId, name: question.subjectName || question.subjectId,
      total: 0, attempted: 0, correct: 0, wrong: 0
    };
    row.total++;
    if (outcomes.has(question.id)) {
      row.attempted++;
      covered++;
      const correct = outcomes.get(question.id);
      if (correct !== null) row[correct ? 'correct' : 'wrong']++;
    }
    subjects.set(question.subjectId, row);
  }
  return { rows: [...subjects.values()].sort((a, b) => a.name.localeCompare(b.name)), covered };
}
