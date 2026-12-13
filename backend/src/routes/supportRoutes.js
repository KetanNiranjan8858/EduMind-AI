import express from 'express';
import { randomUUID } from 'node:crypto';
import db from '../config/db.js';
import { supportedExam } from '../utils/examCatalog.js';
import { sendSupportEmail, supportEmailConfigured } from '../utils/mailer.js';
import { requireUser } from '../utils/session.js';

const router = express.Router();
const recentRequests = new Map();
const categories = new Set(['Enquiry', 'Problem', 'Suggestion']);
const emailPattern = /^[^\s@<>",;:()\\[\]]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

router.get('/', (_req, res) => res.json({ available: true }));

router.post('/', requireUser, express.json({ limit: '12kb' }), async (req, res, next) => {
  const { email, category, message, examId = 'gate_cs' } = req.body || {};
  if (!supportedExam(examId)) {
    return res.status(400).json({ message: 'Choose an exam for your message.' });
  }
  if (typeof email !== 'string' || email.length > 254 || !emailPattern.test(email.trim()) ||
      !categories.has(category) || typeof message !== 'string' || message.trim().length < 10 ||
      message.length > 2000) {
    return res.status(400).json({ message: 'Enter a valid email and a message between 10 and 2,000 characters.' });
  }
  const now = Date.now();
  for (const [key, entry] of recentRequests) if (entry.until <= now) recentRequests.delete(key);
  const key = req.userId || req.ip;
  const entry = recentRequests.get(key) || { count: 0, until: now + 60_000 };
  if (entry.count >= 5) {
    return res.status(429).json({ message: 'Too many messages. Please try again in a minute.' });
  }
  entry.count += 1;
  recentRequests.set(key, entry);

  try {
    await db.query('INSERT INTO candidate_messages (id, exam_id, email, category, message) VALUES (?, ?, ?, ?, ?)',
      [randomUUID(), examId, email.trim(), category, message.trim()]);
  } catch (error) {
    return next(error);
  }
  if (supportEmailConfigured()) {
    await sendSupportEmail({ email: email.trim(), category, message: message.trim(), examId })
      .catch(() => console.warn('[Candidate messages] Email notification unavailable. Message saved in the admin inbox.'));
  }
  return res.status(201).json({ success: true });
});

export async function getCandidateMessages(req, res, next) {
  const { examId, status = 'open', page = '1' } = req.query;
  if (!supportedExam(examId) || !['open', 'resolved', 'all'].includes(status)) {
    return res.status(400).json({ message: 'Choose a valid exam and message status.' });
  }
  try {
    const rows = await db.query('SELECT * FROM candidate_messages WHERE exam_id = ? ORDER BY created_at DESC, id DESC', [examId]);
    const openCount = rows.filter(row => !row.resolved_at).length;
    const messages = rows.filter(row => status === 'all' || Boolean(row.resolved_at) === (status === 'resolved'))
      .sort((a, b) => Number(Boolean(a.resolved_at)) - Number(Boolean(b.resolved_at)));
    const pageSize = 25;
    const pageCount = Math.max(1, Math.ceil(messages.length / pageSize));
    const currentPage = Math.min(pageCount, Math.max(1, Number.parseInt(page, 10) || 1));
    return res.json({
      messages: messages.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(row => ({
        id: row.id, email: row.email, category: row.category, message: row.message,
        createdAt: row.created_at, resolvedAt: row.resolved_at
      })),
      openCount,
      totalCount: rows.length,
      page: currentPage,
      pageCount
    });
  } catch (error) { next(error); }
}

export async function resolveCandidateMessage(req, res, next) {
  if (!supportedExam(req.params.examId)) return res.status(400).json({ message: 'Choose a valid exam.' });
  const { resolved = true } = req.body || {};
  if (typeof resolved !== 'boolean') return res.status(400).json({ message: 'Choose a message resolution status.' });
  try {
    const result = await db.query(
      resolved
        ? 'UPDATE candidate_messages SET resolved_at = COALESCE(resolved_at, CURRENT_TIMESTAMP) WHERE id = ? AND exam_id = ?'
        : 'UPDATE candidate_messages SET resolved_at = NULL WHERE id = ? AND exam_id = ?',
      [req.params.id, req.params.examId]
    );
    if (!result.affectedRows) return res.status(404).json({ message: 'Message not found in this exam.' });
    return res.json({ success: true });
  } catch (error) { next(error); }
}

export default router;
