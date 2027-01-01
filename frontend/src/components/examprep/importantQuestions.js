import { studyQuestionKey } from '../../utils/studyProgress.js';
import { bookmarkExam } from '../../utils/bookmarks.js';

// Use live bank rows so edits and removals are reflected without changing a student's bookmarks.
export function importantBanks(questions, review, examId) {
  const saved = [];
  const important = [];
  const seen = new Set();
  for (const question of questions) {
    if (question.examId && question.examId !== examId) continue;
    const key = studyQuestionKey(question);
    if (seen.has(key)) continue;
    seen.add(key);
    if (review[key]?.bookmarked) saved.push(question);
    if (question.important) important.push(question);
  }
  // Keep a read-only copy of personal marks whose original bank row is gone.
  const older = Object.entries(review).filter(([key, entry]) =>
    entry?.bookmarked && entry.question?.question && !seen.has(key) && bookmarkExam(entry.question) === examId
  ).map(([key, entry]) => ({ key, question: entry.question }));
  return { saved, important, older };
}

export function groupBySubject(questions, subjects) {
  const catalog = new Map(subjects.map(subject => [subject.id, subject]));
  const groups = new Map();
  for (const question of questions) {
    const id = question.subjectId || 'uncategorized';
    const subject = catalog.get(id);
    if (!groups.has(id)) groups.set(id, {
      id, name: subject?.name || question.subjectName || question.subjectId || 'Other questions',
      icon: subject?.icon, questions: [], levels: {}
    });
    const group = groups.get(id);
    group.questions.push(question);
    const level = question.difficulty;
    group.levels[level] = (group.levels[level] || 0) + 1;
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function selectBundles(groups, subjectIds) {
  const selected = new Set(subjectIds);
  const visible = selected.size ? groups.filter(group => selected.has(group.id)) : groups;
  return { visible, questions: visible.flatMap(group => group.questions) };
}

// Keep the focus separate from the subject filter so returning from a bundle restores the selection.
export function importantSearch(kind, subjectIds = [], showQuestions = false, focus) {
  const params = new URLSearchParams({ questions: kind });
  for (const id of subjectIds) params.append('subject', id);
  if (showQuestions) params.set('view', 'list');
  if (focus) {
    params.set('bundle', focus.subjectId);
    params.set('q', focus.questionId);
  }
  return '?' + params.toString();
}

export function readBundle(visible, query) {
  const group = visible.find(item => item.id === query.get('bundle'));
  if (!group?.questions.length) return null;
  // IDs keep the current question stable if the bank is reordered during practice.
  const questionId = query.get('q');
  const index = group.questions.findIndex(question => String(question.id) === questionId);
  return { group, index: Math.max(0, index), removed: Boolean(questionId) && index < 0 };
}
