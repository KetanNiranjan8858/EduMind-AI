const normalize = value => String(value ?? '').trim().toLowerCase();

// History is newest first. Generated tests often have identical titles, so
// use title matching only for old records without an ID and a unique title.
export function indexPracticeTests(tests, attempts, subjects) {
  const byId = new Map();
  const legacyByTitle = new Map();
  const titleCounts = new Map();
  const subjectNames = new Map(subjects.map(subject => [normalize(subject.id), subject.name]));
  for (const attempt of attempts) {
    const id = String(attempt.quiz_id || attempt.quiz?.id || '');
    const key = id || normalize(attempt.quiz_title);
    const index = id ? byId : legacyByTitle;
    if (key && !index.has(key)) index.set(key, attempt);
  }
  for (const test of tests) {
    const title = normalize(test.title);
    titleCounts.set(title, (titleCounts.get(title) || 0) + 1);
  }
  return tests.map(test => {
    const title = normalize(test.title);
    const latestAttempt = byId.get(String(test.id)) ||
      (titleCounts.get(title) === 1 ? legacyByTitle.get(title) : undefined);
    const ids = String(test.subjectIds ?? test.subject_ids ?? test.subjectId ?? '')
      .split(',').map(normalize).filter(Boolean);
    const names = ids.map(id => id === 'all' ? 'All subjects' : subjectNames.get(id) || id).join(', ');
    return { test, latestAttempt, ids, names, searchText: [title, ...ids, normalize(names)].join(' ') };
  });
}

export function filterPracticeTests(index, selectedSubjectIds, query) {
  const selected = new Set(selectedSubjectIds.map(normalize));
  const search = normalize(query);
  return index.filter(({ ids, searchText }) =>
    selected.size && (selected.has('all') || !ids.length || ids.includes('all') || ids.some(id => selected.has(id))) &&
    searchText.includes(search)
  );
}
