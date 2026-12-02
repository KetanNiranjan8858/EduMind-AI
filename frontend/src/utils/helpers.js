import { gradeAttempt } from '../../../backend/src/utils/examScoring.js';
export { getSafeOptions, getQuestionRules, hasResponse } from '../../../backend/src/utils/examScoring.js';

/**
 * Clean question statement by strictly stripping file names, document titles,
 * and prefixes like "Based on...", "According to...", "[Medium]", etc.
 */
export function cleanQuestionStatement(questionText, sourceFiles = []) {
  if (!questionText || typeof questionText !== 'string') return '';
  let clean = questionText.trim();

  // Strip leading [Easy] / [Medium] / [Hard]
  clean = clean.replace(/^\[(Easy|Medium|Hard|Assessment|Gate)\]\s*/i, '');

  // Strip patterns like:
  // "Based on the source material '...':"
  // "Based on the uploaded documents:"
  // "Based on the provided document '...':"
  // "According to the uploaded files '...':"
  clean = clean.replace(/^Based on (the )?(source material|uploaded documents?|documents?|notes?|source|sources|text)[^:?\n]*[:,-]\s*/i, '');
  clean = clean.replace(/^(According to|In the document|In the file|In)\s+["']?[^:?\n]+["']?[:,-]\s*/i, '');

  // Strip explicit file names if passed in sourceFiles
  if (Array.isArray(sourceFiles)) {
    for (const sf of sourceFiles) {
      if (!sf || typeof sf !== 'string') continue;
      const base = sf.replace(/\.[^/.]+$/, '');
      const escapedSf = sf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedBase = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      clean = clean.replace(new RegExp(`^.*?(${escapedSf}|${escapedBase})["']?\\s*[:,-]?\\s*`, 'i'), '');
    }
  }

  // Strip generic extensions like file.pdf, file.docx
  clean = clean.replace(/^.*?[\w,\s-]+\.(pdf|docx|txt|md|pptx)["']?\s*[:,-]?\s*/i, '');

  // Clean template prefix if present
  clean = clean.replace(/^Regarding\s+["']?[^:?\n]+["']?,\s*which\s+/i, 'Which ');

  // Capitalize first letter
  if (clean.length > 0) {
    clean = clean.charAt(0).toUpperCase() + clean.slice(1);
  }

  return clean || questionText;
}

export function calculateScore(questions, userAnswers, questionTimes) {
  const stats = gradeAttempt(questions, userAnswers, questionTimes);
  stats.reviewBreakdown.forEach(item => {
    item.questionText = cleanQuestionStatement(item.questionText);
  });
  return stats;
}

/**
 * Format seconds into mm:ss or hh:mm:ss
 */
export function formatTime(seconds) {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Human-friendly file size
 */
export function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function summarizeExamSubjects(attempts) {
  const subjects = new Map();

  for (const { quiz, userAnswers, questionTimes } of attempts) {
    if (!quiz?.questions?.length || !userAnswers) continue;
    const { reviewBreakdown } = calculateScore(quiz.questions, userAnswers, questionTimes ?? {});
    const subjectsInAttempt = new Set();

    for (const [index, answer] of reviewBreakdown.entries()) {
      const subjectId = quiz.questions[index].subjectId || quiz.subjectId;
      if (!subjectId || !answer.isAttempted) continue;
      if (!subjects.has(subjectId)) {
        subjects.set(subjectId, { attempted: 0, correct: 0, timeSeconds: 0, attemptsCount: 0 });
      }
      const subject = subjects.get(subjectId);
      subject.attempted += 1;
      subject.correct += Number(answer.isCorrect);
      subject.timeSeconds += Number(answer.timeSpent) || 0;
      subjectsInAttempt.add(subjectId);
    }

    for (const subjectId of subjectsInAttempt) subjects.get(subjectId).attemptsCount += 1;
  }

  return subjects;
}
