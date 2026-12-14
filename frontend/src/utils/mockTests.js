const normalized = value => String(value ?? '').trim().toLowerCase();

// Several papers generated for the same subject and size share a title.
// A legacy title is useful only when it identifies a single paper.
export function indexMockAttempts(tests, attempts) {
  const byId = new Map();
  const testIds = new Set(tests.map(test => test.id));
  const byTitle = new Map();
  for (const test of tests) {
    const title = normalized(test.title);
    if (title) byTitle.set(title, byTitle.has(title) ? null : test.id);
  }
  for (const attempt of attempts) {
    const id = attempt.quiz_id || attempt.quiz?.id || byTitle.get(normalized(attempt.quiz_title));
    if (!testIds.has(id)) continue;
    const last = byId.get(id);
    if (!last || (Date.parse(attempt.submitted_at) || 0) > (Date.parse(last.submitted_at) || 0)) byId.set(id, attempt);
  }
  return byId;
}

export function filterMockTests(tests, subjects, selected, query) {
  if (!selected.length) return [];
  const term = normalized(query);
  const names = new Map(subjects.map(subject => [subject.id, [subject.name, subject.shortName]]));
  return tests.filter(test => {
    const raw = test.subjectIds || test.subject_ids || test.subjectId;
    const ids = raw ? (Array.isArray(raw) ? raw : String(raw).split(',')).map(normalized).filter(Boolean)
      : [...new Set((test.questions || []).map(question => question.subjectId).filter(Boolean))];
    if (!selected.includes('all') && ids.length && !ids.includes('all') && !selected.some(id => ids.includes(id))) return false;
    return !term || [test.title, ...ids.flatMap(id => [id, ...(names.get(id) || [])])]
      .some(value => normalized(value).includes(term));
  });
}
