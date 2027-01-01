// A test stores a snapshot. Practice should always use the latest bank version,
// including corrected answers and diagrams. Never re-use a deleted snapshot.
export function testQuestionPool(bank, questions, examId) {
  const ids = new Set();
  for (const q of questions || []) {
    if (q.examId && q.examId !== examId) continue;
    if (q.dbQuestionId) ids.add(q.dbQuestionId);
  }
  return bank.filter(row => (row.examId ?? row.exam_id) === examId && ids.has(row.id));
}
