import { calculateScore } from '../../utils/helpers';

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

export default function QuestionProgressTable({ rows }) {
  return (
    <section className="prep-surface min-w-0 space-y-2 p-3.5 sm:p-5">
      <header>
        <h3 className="font-bold">Subject-wise question progress</h3>
        <p className="text-xs text-slate-300">Each bank question counts once. Accuracy uses scored answers.</p>
      </header>
      {rows.length ? <table className="prep-coverage-table text-xs sm:text-sm">
        <thead><tr><th scope="col">Subject</th><th scope="col">Attempted</th><th scope="col">Correct</th>
          <th scope="col">Wrong</th><th scope="col">Accuracy</th></tr></thead>
        <tbody>{rows.map(row => {
          const scored = row.correct + row.wrong;
          return <tr key={row.id}>
            <th scope="row">{row.name}</th><td>{row.attempted}/{row.total}</td><td>{row.correct}</td><td>{row.wrong}</td>
            <td>{scored ? Math.round(100 * row.correct / scored) + '%' : '—'}</td>
          </tr>;
        })}</tbody>
      </table> : <p className="text-sm">Question coverage will appear here once this exam has questions.</p>}
    </section>
  );
}
