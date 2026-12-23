import db from '../config/db.js';
import { dashboardAvailable, supportedExam } from '../utils/examCatalog.js';
import { isBankQuestionId } from './practiceActivityController.js';

// Import older browsers' marks only when a question has no previous decision.
// Keep explicit removals so stale copies on other devices cannot undo them.
export async function syncBookmarks(req, res, next) {
  const { accountId, examId, importIds = [], changes = [] } = req.body || {};
  const userId = req.user.id;
  if (accountId !== userId) return res.status(409).json({ message: 'Sign in again to sync saved questions.' });
  if (!supportedExam(examId) || !Array.isArray(importIds) || importIds.length > 5000 ||
      !importIds.every(isBankQuestionId) || !Array.isArray(changes) || changes.length > 5000 ||
      !changes.every(item => isBankQuestionId(item?.id) && typeof item.bookmarked === 'boolean')) {
    return res.status(400).json({ message: 'Invalid saved question selection.' });
  }
  if (!dashboardAvailable(req, res, examId)) return;
  try {
    const read = () => db.query('SELECT * FROM exam_question_bookmarks WHERE user_id = ? AND exam_id = ?', [userId, examId]);
    let rows = await read();
    const known = new Set(rows.map(row => row.question_id));
    const edits = new Map(changes.map(item => [item.id, item.bookmarked]));
    const imports = [...new Set(importIds)].filter(id => !known.has(id) && !edits.has(id));
    const requested = [...imports, ...edits.keys()];
    if (requested.length) {
      const questions = await db.query('SELECT id FROM exam_prep_questions WHERE exam_id = ? AND id IN (?)', [examId, requested]);
      const valid = new Set(questions.map(row => row.id));
      const additions = imports.filter(id => valid.has(id)).map(id => [userId, examId, id, 1]);
      const updates = [...edits].filter(([id]) => valid.has(id)).map(([id, marked]) => [userId, examId, id, Number(marked)]);
      if (additions.length) await db.query(
        'INSERT IGNORE INTO exam_question_bookmarks (user_id, exam_id, question_id, bookmarked) VALUES ?', [additions]);
      if (updates.length) await db.query(
        'INSERT INTO exam_question_bookmarks (user_id, exam_id, question_id, bookmarked) VALUES ? ON DUPLICATE KEY UPDATE bookmarked = VALUES(bookmarked)', [updates]);
      rows = await read();
    }
    res.set('Cache-Control', 'private, no-store');
    return res.json({ bookmarks: rows.map(row => ({ id: row.question_id, bookmarked: Boolean(Number(row.bookmarked)) })) });
  } catch (error) { next(error); }
}
