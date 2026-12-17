import { readPyq } from './pyq.js';

export function defaultPenalty(questionType, marks) {
  return questionType === 'MCQ' ? (marks === 2 ? 0.66 : 0.33) : 0;
}

export function questionMetadata(question) {
  const answer = String(question.correct_answer ?? '');
  const inferredType = !question.option_a && !question.option_b && !/^[A-D](?:\s*,\s*[A-D])*$/i.test(answer)
    ? 'NAT'
    : answer.includes(',') ? 'MSQ' : 'MCQ';
  const questionType = (question.question_type || inferredType).toUpperCase();
  const marks = Number(question.marks ?? (question.difficulty === 'Hard' ? 2 : 1));
  const paper = readPyq(question.question_text, question.topic);
  return {
    questionType, marks, negativeMarks: Number(question.negative_marks ?? defaultPenalty(questionType, marks)),
    important: Number(question.is_important) === 1, pyqYear: paper?.year ?? null,
    pyqPaper: paper?.number && paper.set ? { year: paper.year, set: paper.set, number: paper.number } : null
  };
}
