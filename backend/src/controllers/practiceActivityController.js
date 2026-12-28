import db from '../config/db.js';
import { gradeAttempt } from '../utils/examScoring.js';
import { dashboardAvailable, supportedExam } from '../utils/examCatalog.js';
import { loadProgressQuestions, recordQuestionProgress, validProgressAnswer } from '../utils/questionProgress.js';

export function isBankQuestionId(id) {
  return typeof id === 'string' && id.length > 0 && id.length <= 64;
}

export async function getPracticeActivity(userId) {
  const rows = await db.query('SELECT * FROM practice_activity WHERE user_id = ? ORDER BY completed_at DESC', [userId]);
  return rows.map(row => ({
    id: row.id, attempted: Number(row.attempted), correct: row.correct == null ? null : Number(row.correct),
    skipped: row.skipped == null ? null : Number(row.skipped),
    questionSeconds: row.question_seconds == null ? null : Number(row.question_seconds),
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
  const {
    id, attempted, correct: reportedCorrect = null, skipped = null, questionSeconds = null,
    examId = null, completedAt = Date.now(), questionIds = null, answers
  } = req.body || {};
  let correct = reportedCorrect;
  const now = Date.now();
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(id)
    || !Number.isInteger(attempted) || attempted < 0 || attempted > 5000
    || (skipped !== null && (!Number.isInteger(skipped) || skipped < 0 || attempted + skipped > 5000))
    || (attempted === 0 && !(skipped > 0))
    || (questionSeconds !== null && (skipped === null || !Number.isInteger(questionSeconds) ||
      questionSeconds < 0 || questionSeconds > 2_147_483_647))
    || (correct !== null && (!Number.isInteger(correct) || correct < 0 || correct > attempted))
    || (examId !== null && !supportedExam(examId))
    || (questionIds !== null && (!Array.isArray(questionIds) || questionIds.length > attempted || !questionIds.every(isBankQuestionId)))
    || !Number.isFinite(completedAt) || completedAt < now - 35 * 86_400_000 || completedAt > now + 60_000) {
    return res.status(400).json({ success: false, message: 'Invalid practice activity.' });
  }

  const answerEntries = answers && typeof answers === 'object' && !Array.isArray(answers) ? Object.entries(answers) : [];
  const bankIds = new Set(questionIds || []);
  if (answers !== undefined && (!examId || !answerEntries.length || answerEntries.length !== bankIds.size ||
    answerEntries.some(([id, answer]) => !bankIds.has(id) || !validProgressAnswer(answer)))) {
    return res.status(400).json({ message: 'Invalid practice answers.' });
  }
  if (answers !== undefined && !dashboardAvailable(req, res, examId)) return;

  const answerMap = new Map(answerEntries);
  let validatedQuestions;
  // Score complete sets of bank answers with the same rules as timed papers.
  // Older clients can still submit summaries for small practice sessions.
  if (attempted > 1000 && answerMap.size !== attempted) {
    return res.status(400).json({ message: 'Missing practice answers.' });
  }
  if (attempted === 0) correct = 0;
  if (attempted && answerMap.size === attempted) {
    try {
      validatedQuestions = await loadProgressQuestions(examId, answerMap);
    } catch (error) { return next(error); }
    if (validatedQuestions.length === attempted) {
      correct = gradeAttempt(validatedQuestions, answers).correctCount;
    } else if (attempted > 1000) {
      return res.status(400).json({ message: 'Invalid practice questions.' });
    }
  }

  const idsJson = bankIds.size ? JSON.stringify([...bankIds]) : null;
  let status = 201;
  try {
    await db.query(
      `INSERT INTO practice_activity
        (user_id, id, attempted, correct, exam_id, completed_at, question_ids_json, skipped, question_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, id, attempted, correct, examId, new Date(completedAt), idsJson, skipped, questionSeconds]);
  } catch (err) {
    if (err.code !== 'ER_DUP_ENTRY') return next(err);
    status = 200;
    try {
      // A retry may fill missing fields but must never replace an existing result.
      if (correct !== null || examId !== null || idsJson || skipped !== null) {
        await db.query(
          `UPDATE practice_activity SET correct = COALESCE(correct, ?), exam_id = COALESCE(exam_id, ?),
             question_ids_json = COALESCE(question_ids_json, ?), skipped = COALESCE(skipped, ?),
             question_seconds = COALESCE(question_seconds, ?)
           WHERE user_id = ? AND id = ? AND attempted = ?
             AND (exam_id IS NULL OR ? IS NULL OR exam_id = ?)
             AND (skipped IS NULL OR ? IS NULL OR skipped = ?)`,
          [correct, examId, idsJson, skipped, questionSeconds, req.user.id, id, attempted, examId, examId, skipped, skipped]);
      }
    } catch (updateError) {
      return next(updateError);
    }
  }
  try {
    if (req.user.role === 'student' && answerEntries.length) {
      const saved = status === 200 ? (await getPracticeActivity(req.user.id)).find(run => run.id === id) : null;
      if (!saved || (saved.examId === examId && saved.attempted === attempted &&
        saved.questionIds?.length === bankIds.size && saved.questionIds.every(questionId => bankIds.has(questionId)))) {
        await recordQuestionProgress(req.user.id, examId, answerMap, new Date(saved?.completedAt ?? completedAt), validatedQuestions);
      }
    }
    return res.status(status).json({ success: true });
  } catch (error) { next(error); }
}
