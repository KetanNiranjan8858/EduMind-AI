import db from '../config/db.js';
import { supportedExam } from '../utils/examCatalog.js';

export function isBankQuestionId(id) {
  return typeof id === 'string' && id.length > 0 && id.length <= 64;
}

export async function getPracticeActivity(userId) {
  const rows = await db.query('SELECT * FROM practice_activity WHERE user_id = ? ORDER BY completed_at DESC', [userId]);
  return rows.map(row => ({
    id: row.id, attempted: Number(row.attempted), correct: row.correct == null ? null : Number(row.correct),
    examId: row.exam_id ?? null, completedAt: row.completed_at,
    ...(row.question_ids_json != null ? { questionIds: typeof row.question_ids_json === 'string' ? JSON.parse(row.question_ids_json) : row.question_ids_json } : {})
  }));
}

export async function listPracticeActivity(req, res, next) {
  try {
    return res.json({ success: true, activity: await getPracticeActivity(req.user.id) });
  } catch (err) {
    next(err);
  }
}

export async function savePracticeActivity(req, res, next) {
  const { id, attempted, correct = null, examId = null, completedAt = Date.now(), questionIds = null } = req.body || {};
  const now = Date.now();
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(id)
    || !Number.isInteger(attempted) || attempted < 1 || attempted > 1000
    || (correct !== null && (!Number.isInteger(correct) || correct < 0 || correct > attempted))
    || (examId !== null && !supportedExam(examId))
    || (questionIds !== null && (!Array.isArray(questionIds) || questionIds.length > attempted || !questionIds.every(isBankQuestionId)))
    || !Number.isFinite(completedAt) || completedAt < now - 35 * 86_400_000 || completedAt > now + 60_000) {
    return res.status(400).json({ success: false, message: 'Invalid practice activity.' });
  }

  try {
    await db.query('INSERT INTO practice_activity (user_id, id, attempted, correct, exam_id, completed_at, question_ids_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.user.id, id, attempted, correct, examId, new Date(completedAt), questionIds?.length ? JSON.stringify([...new Set(questionIds)]) : null]);
    return res.status(201).json({ success: true });
  } catch (err) {
    if (err.code !== 'ER_DUP_ENTRY') return next(err);
    try {
      if (correct !== null || examId !== null || questionIds?.length) {
        await db.query('UPDATE practice_activity SET correct = COALESCE(correct, ?), exam_id = COALESCE(exam_id, ?), question_ids_json = COALESCE(question_ids_json, ?) WHERE user_id = ? AND id = ? AND attempted = ?',
          [correct, examId, questionIds?.length ? JSON.stringify([...new Set(questionIds)]) : null, req.user.id, id, attempted]);
      }
      return res.json({ success: true });
    } catch (updateError) {
      next(updateError);
    }
  }
}
