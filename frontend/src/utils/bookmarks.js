export function bookmarkExam(question) {
  if (question?.examId) return question.examId;
  if (question?.subjectId?.startsWith('cgl_')) return 'ssc_cgl';
  return question?.subjectId?.startsWith('ssc_') ? 'ssc_chsl' : 'gate_cs';
}

function fingerprint(question) {
  const stem = question?.question?.trim().replace(/\s+/g, ' ');
  if (!question?.subjectId || !stem) return null;
  return JSON.stringify([question.subjectId, stem, question.imageUrl || '']);
}

// Older timed papers could store only a position or a text key. Never guess
// between duplicate stems, exams, or different images.
export function reconnectBookmarks(progress, questions, examId) {
  const byId = new Map();
  const byText = new Map();
  for (const question of questions) {
    if (question.examId && question.examId !== examId) continue;
    byId.set('bank:' + question.id, question);
    const text = fingerprint(question);
    if (text) byText.set(text, byText.has(text) ? null : question);
  }
  const review = { ...progress.review };
  let changed = false;
  for (const [oldKey, entry] of Object.entries(progress.review)) {
    if (!entry?.bookmarked || (entry.question && bookmarkExam(entry.question) !== examId)) continue;
    const old = entry.question;
    const id = old?.dbQuestionId ?? (typeof old?.id === 'string' ? old.id : null);
    const question = byId.get(oldKey) || (id != null && byId.get('bank:' + id)) || byText.get(fingerprint(old));
    if (!question) continue;
    const key = 'bank:' + question.id;
    if (oldKey === key && old?.question && old?.examId) continue;
    const current = review[key];
    const marked = progress.bookmarkChanges?.[key]?.bookmarked ?? true;
    delete review[oldKey];
    const prior = current?.scheduled ? current : entry;
    if (marked || prior.scheduled) review[key] = { ...prior, question, bookmarked: marked };
    changed = true;
  }
  return changed ? { ...progress, review } : progress;
}

export function bookmarkRequest(progress, questions, examId) {
  const importIds = [];
  const changes = [];
  for (const question of questions) {
    if (question.examId && question.examId !== examId) continue;
    const key = 'bank:' + question.id;
    const pending = progress.bookmarkChanges?.[key];
    if (pending?.examId === examId) changes.push({ id: question.id, bookmarked: pending.bookmarked });
    else if (progress.review[key]?.bookmarked) importIds.push(question.id);
  }
  return { importIds, changes };
}

export function mergeBookmarks(progress, questions, examId, bookmarks, sent, now = Date.now()) {
  const bank = new Map(questions.filter(q => !q.examId || q.examId === examId).map(q => [q.id, q]));
  const review = { ...progress.review };
  const pending = { ...progress.bookmarkChanges };
  let changed = false;
  for (const { id, bookmarked } of bookmarks) {
    const key = 'bank:' + id;
    const question = bank.get(id);
    if (!question) continue;
    if (pending[key]) {
      // A later click while this request was running has priority.
      if (pending[key] !== sent?.[key] || pending[key].bookmarked !== bookmarked) continue;
      delete pending[key];
      changed = true;
    }
    const previous = review[key];
    if (Boolean(previous?.bookmarked) === bookmarked) continue;
    if (!bookmarked && !previous?.scheduled) delete review[key];
    else review[key] = { ...previous, question, dueAt: previous?.dueAt ?? now, bookmarked };
    changed = true;
  }
  return changed ? { ...progress, review, bookmarkChanges: Object.keys(pending).length ? pending : undefined } : progress;
}
