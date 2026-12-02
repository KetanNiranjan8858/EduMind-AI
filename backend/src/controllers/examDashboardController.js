import db from '../config/db.js';
import { resourceNotFound } from '../utils/ownership.js';

import { defaultSscDashboard } from '../utils/examCatalog.js';

export async function getExamDashboard(req, res, next) {
  if (req.params.examId !== 'ssc_chsl') return resourceNotFound(res);
  try {
    const [saved] = await db.query('SELECT * FROM exam_dashboard_content WHERE exam_id = ?', [req.params.examId]);
    const { heading, summary, announcement } = saved || defaultSscDashboard;
    return res.json({ success: true, dashboard: { heading, summary, announcement } });
  } catch (error) { next(error); }
}

export async function updateExamDashboard(req, res, next) {
  if (req.params.examId !== 'ssc_chsl') return resourceNotFound(res);
  try {
    const heading = typeof req.body?.heading === 'string' ? req.body.heading.trim() : '';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const announcement = typeof req.body?.announcement === 'string' ? req.body.announcement.trim() : '';
    if (!heading || heading.length > 100 || !summary || summary.length > 600 || announcement.length > 500) {
      return res.status(400).json({ success: false, message: 'Enter a heading and overview within the stated limits.' });
    }
    await db.query(
      'INSERT INTO exam_dashboard_content (exam_id, heading, summary, announcement) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE heading = ?, summary = ?, announcement = ?',
      [req.params.examId, heading, summary, announcement, heading, summary, announcement]
    );
    return res.json({ success: true, dashboard: { heading, summary, announcement } });
  } catch (error) { next(error); }
}
