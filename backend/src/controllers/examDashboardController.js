import db from '../config/db.js';
import { randomUUID } from 'node:crypto';
import { resourceNotFound } from '../utils/ownership.js';

import { allCustomExams, customExam, defaultSscDashboard, examName, registerCustomExam, supportedExam } from '../utils/examCatalog.js';

const defaultGateDashboard = {
  heading: 'GATE CS / IT Exam Prep',
  summary: 'Practise by subject, attempt previous-year papers, and review topics that need more work.',
  announcement: ''
};

export async function getExamDashboard(req, res, next) {
  if (!supportedExam(req.params.examId)) return resourceNotFound(res);
  try {
    const [saved] = await db.query('SELECT * FROM exam_dashboard_content WHERE exam_id = ?', [req.params.examId]);
    const custom = customExam(req.params.examId);
    const defaults = custom ? { heading: custom.name + ' Exam Prep', summary: custom.summary, announcement: '' } :
      req.params.examId === 'ssc_chsl' ? defaultSscDashboard : defaultGateDashboard;
    const { heading, summary, announcement } = saved || defaults;
    return res.json({ success: true, dashboard: { heading, summary, announcement } });
  } catch (error) { next(error); }
}

export function listCustomExamDashboards(_req, res) {
  return res.json({ exams: allCustomExams() });
}

export async function createExamDashboard(req, res, next) {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
  const rawSubjects = req.body?.subjects;
  if (!name || name.length > 50 || !summary || summary.length > 600 ||
      !Array.isArray(rawSubjects) || rawSubjects.length < 1 || rawSubjects.length > 16 ||
      rawSubjects.some(subject => typeof subject !== 'string' || !subject.trim() || subject.trim().length > 80)) {
    return res.status(400).json({ message: 'Enter an exam name, an overview, and 1–16 subject names.' });
  }
  const names = rawSubjects.map(subject => subject.trim());
  if (new Set(names.map(subject => subject.toLowerCase())).size !== names.length) {
    return res.status(400).json({ message: 'Enter each subject once.' });
  }
  const existingNames = [examName('gate_cs'), examName('ssc_chsl'), ...allCustomExams().map(exam => exam.name)];
  if (existingNames.some(existing => existing.toLowerCase() === name.toLowerCase())) {
    return res.status(409).json({ message: 'An exam dashboard already uses that name.' });
  }
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
  const examId = 'exam_' + (slug ? slug + '-' : '') + randomUUID().slice(0, 8);
  const subjects = names.map((subject, index) => ({ id: examId + '_s' + (index + 1), name: subject }));
  const subjectsJson = JSON.stringify(subjects);
  try {
    await db.query('INSERT INTO custom_exam_dashboards (exam_id, name, summary, subjects_json) VALUES (?, ?, ?, ?)',
      [examId, name, summary, subjectsJson]);
    return res.status(201).json({ exam: registerCustomExam({ exam_id: examId, name, summary, subjects_json: subjects }) });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'An exam dashboard already uses that name.' });
    return next(error);
  }
}

export async function updateExamDashboard(req, res, next) {
  if (!supportedExam(req.params.examId)) return resourceNotFound(res);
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
