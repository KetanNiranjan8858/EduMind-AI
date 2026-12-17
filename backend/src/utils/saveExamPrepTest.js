export function saveExamPrepTest(query, { quiz, ownerId, subjectIds, rememberGeneration }) {
  const { questions, ...summary } = quiz;
  return query(
    'INSERT INTO exam_prep_tests (id, exam_id, title, subject_ids, difficulty, total_questions, time_limit_minutes, questions_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      quiz.id, quiz.track, quiz.quizTitle, subjectIds, quiz.difficulty, quiz.totalQuestions, quiz.timeLimitMinutes,
      JSON.stringify({ ownerId, questions, weeklyChallenge: quiz.weeklyChallenge, generation: rememberGeneration ? summary : undefined })
    ]
  );
}
