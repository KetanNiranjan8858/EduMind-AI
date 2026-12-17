import { createHash, randomUUID } from 'node:crypto';
import db from '../config/db.js';
import { questionIdentifiers } from '../utils/questionIdentifiers.js';
import { imageUrl } from './examPrepMediaController.js';
import { resourceNotFound } from '../utils/ownership.js';
import { supportedExam } from '../utils/examCatalog.js';

const reasons = new Set(['wrong_answer', 'unclear_wording', 'image_problem', 'explanation_problem', 'other']);

export async function createQuestionReport(req, res) {
  const { id } = req.params;
  const { reason, details = '' } = req.body || {};
  if (!reasons.has(reason) || typeof details !== 'string' || details.trim().length > 500) {
    return res.status(400).json({ success: false, message: 'Choose a reason and keep details to 500 characters or fewer.' });
  }
  if (id.length > 64) return resourceNotFound(res);

  try {
    const [question] = await db.query('SELECT * FROM exam_prep_questions WHERE id = ?', [id]);
    if (!question) return resourceNotFound(res);

    const reporter = req.userId ? 'user:' + req.userId : 'guest';
    const activeKey = createHash('sha256').update(JSON.stringify([question.id, reason, reporter])).digest('hex');
    await db.query(
      'INSERT INTO question_reports (id, question_id, reason, details, subject_id, subject_name, topic, question_text, image_name, active_key, exam_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [randomUUID(), question.id, reason, details.trim(), question.subject_id, question.subject_name, question.topic || '', question.question_text, question.image_name || null, activeKey, question.exam_id || 'gate_cs']
    );
    return res.status(201).json({ success: true });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.json({ success: true, duplicate: true });
    console.error('[Question Reports] Could not save report:', error.code || error.name);
    return res.status(500).json({ success: false, message: 'Could not send the report.' });
  }
}

export async function getQuestionReports(req, res) {
  const { status = 'open', reason = '', subjectId = '', search = '', page = '1', examId } = req.query;
  if (!['all', 'open', 'resolved'].includes(status) || (reason !== '' && !reasons.has(reason))
    || typeof search !== 'string' || typeof subjectId !== 'string' || (examId !== undefined && !supportedExam(examId))) {
    return res.status(400).json({ success: false, message: 'Invalid report filters.' });
  }

  try {
    const stored = await db.query('SELECT * FROM question_reports ORDER BY created_at DESC, id DESC');
    const legacyExams = new Map(await Promise.all(
      [...new Set(stored.filter(report => !report.exam_id).map(report => report.question_id))].map(async id => {
        const [question] = await db.query('SELECT * FROM exam_prep_questions WHERE id = ?', [id]);
        return [id, question?.exam_id];
      })
    ));
    const visible = stored.map(report => ({
      ...report, exam_id: report.exam_id || legacyExams.get(report.question_id) ||
        (report.subject_id.startsWith('ssc_') || report.question_id.startsWith('ssc-') ? 'ssc_chsl' : 'gate_cs')
    }))
      .filter(report => !examId || report.exam_id === examId);
    const codes = await db.getQuestionSubjectCodes(visible.map(report => report.subject_id));
    const rows = visible.map(report => ({ ...report, ...questionIdentifiers({ id: report.question_id, subject_id: report.subject_id }, codes) }));
    const query = search.trim().toLowerCase();
    const filtered = rows.filter(report => {
      const reportStatus = report.resolved_at ? 'resolved' : 'open';
      return (status === 'all' || status === reportStatus)
        && (!reason || reason === report.reason)
        && (!subjectId || subjectId === report.subject_id)
        && (!query || [report.question_text, report.subject_name, report.topic, report.details, report.question_id, report.questionCode]
          .some(value => value?.toLowerCase().includes(query)));
    });
    const pageSize = 25;
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    const currentPage = Math.min(pageCount, Math.max(1, Number.parseInt(page, 10) || 1));
    const reports = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(report => ({
      id: report.id,
      examId: report.exam_id,
      questionId: report.question_id,
      questionCode: report.questionCode,
      question: report.question_text,
      subjectId: report.subject_id,
      subjectName: report.subject_name,
      topic: report.topic,
      imageUrl: imageUrl(report.image_name),
      details: report.details,
      reason: report.reason,
      status: report.resolved_at ? 'resolved' : 'open',
      createdAt: report.created_at,
      resolvedAt: report.resolved_at
    }));
    return res.json({ success: true, reports, total: filtered.length, page: currentPage, pageCount });
  } catch (error) {
    console.error('[Question Reports] Could not list reports:', error.code || error.name);
    return res.status(500).json({ success: false, message: 'Could not load reports.' });
  }
}

export async function resolveQuestionReport(req, res) {
  try {
    const result = await db.query(
      'UPDATE question_reports SET resolved_at = COALESCE(resolved_at, CURRENT_TIMESTAMP), active_key = NULL WHERE id = ?',
      [req.params.id]
    );
    if (!result.affectedRows) return resourceNotFound(res);
    return res.json({ success: true });
  } catch (error) {
    console.error('[Question Reports] Could not resolve report:', error.code || error.name);
    return res.status(500).json({ success: false, message: 'Could not resolve the report.' });
  }
}
