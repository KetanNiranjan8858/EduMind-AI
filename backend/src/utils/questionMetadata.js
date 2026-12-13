export function defaultPenalty(questionType, marks) {
  return questionType === 'MCQ' ? (marks === 2 ? 0.66 : 0.33) : 0;
}

export function gatePaperQuestion(question) {
  const match = /^\s*\(PYQ\)\s*GATE\s+((?:19|20)\d{2})\s+(CS[12])\s*[·–-]\s*Q(\d{1,2})\b/i.exec(question.question_text || '');
  return match ? { year: Number(match[1]), set: match[2].toUpperCase(), number: Number(match[3]) } : null;
}

export function questionMetadata(question) {
  const answer = String(question.correct_answer ?? '');
  const inferredType = !question.option_a && !question.option_b && !/^[A-D](?:\s*,\s*[A-D])*$/i.test(answer)
    ? 'NAT'
    : answer.includes(',') ? 'MSQ' : 'MCQ';
  const questionType = (question.question_type || inferredType).toUpperCase();
  const marks = Number(question.marks ?? (question.difficulty === 'Hard' ? 2 : 1));
  const paper = /^\s*\(PYQ\)\s*[^\r\n]*?\b((?:19|20)\d{2})\b/i.exec(question.question_text || '') ||
    /\b((?:19|20)\d{2})\b[^\r\n]*\bPYQ\b/i.exec(question.topic || '');
  return {
    questionType, marks, negativeMarks: Number(question.negative_marks ?? defaultPenalty(questionType, marks)),
    important: Number(question.is_important) === 1, pyqYear: paper ? Number(paper[1]) : null,
    pyqPaper: gatePaperQuestion(question)
  };
}
