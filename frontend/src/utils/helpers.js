import { gradeAttempt } from '../../../backend/src/utils/examScoring.js';
export { getSafeOptions, getQuestionRules, hasResponse } from '../../../backend/src/utils/examScoring.js';

/**
 * Clean question statement by strictly stripping file names, document titles,
 * and prefixes like "Based on...", "According to...", "[Medium]", etc.
 */
export function cleanQuestionStatement(questionText, sourceFiles = []) {
  if (!questionText || typeof questionText !== 'string') return '';
  let clean = questionText.trim();

  // Strip only explicit source labels. "In a 32-bit system, ..." and
  // identifiers like "i" or "x" are part of the problem statement.
  clean = clean.replace(/^\[(Easy|Medium|Hard|Assessment|Gate)\]\s*/i, '');
  clean = clean.replace(/^(?:based on|according to|in)\s+(?:the\s+)?(?:uploaded\s+|provided\s+)?(?:source material|documents?|notes?|sources?|text|files?)(?:\s+["'][^"'\n]+["'])?\s*[:,–-]\s*/i, '');
  clean = clean.replace(/^(?:(?:based on|according to|in)\s+)?["']?[^"':,?\n]+\.(?:pdf|docx?|txt|md|pptx?)["']?\s*[:,–-]\s*/i, '');
  for (const file of Array.isArray(sourceFiles) ? sourceFiles : []) {
    if (typeof file !== 'string' || !file.trim()) continue;
    const escaped = file.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp('^(?:(?:based on|according to|in)\\s+)?["\\x27]?' + escaped + '["\\x27]?\\s*[:,–-]\\s*', 'i'), '');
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
  const value = Math.floor(Number(seconds));
  if (!Number.isFinite(value) || value < 0) return '00:00';
  const parts = [Math.floor(value / 60) % 60, value % 60];
  if (value >= 3600) parts.unshift(Math.floor(value / 3600));
  return parts.map(part => String(part).padStart(2, '0')).join(':');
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
