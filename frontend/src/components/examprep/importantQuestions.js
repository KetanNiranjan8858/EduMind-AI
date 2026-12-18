import { studyQuestionKey } from '../../utils/studyProgress.js';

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
  return { saved, important };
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

export function importantSearch(kind, subjectIds = [], showQuestions = false) {
  const params = new URLSearchParams({ questions: kind });
  for (const id of subjectIds) params.append('subject', id);
  if (showQuestions) params.set('view', 'list');
  return '?' + params.toString();
}
