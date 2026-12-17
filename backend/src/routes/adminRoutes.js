import { createExamDashboard, updateDashboardVisibility, updateExamDashboard } from '../controllers/examDashboardController.js';
import { editPublishedTest } from '../controllers/examPrepController.js';
import { listManagedPapers, savePaper } from '../controllers/pyqController.js';
import { importArchivePaper } from '../services/gateArchive.js';
import express from 'express';
import {
  getAllStudents,
  getAdminQuestions,
  createAdminQuestion,
  bulkCreateAdminQuestions,
  setQuestionImportance,
  updateAdminQuestion,
  deleteAdminQuestion,
  bulkDeleteAdminQuestions,
  getAdminTopics,
  addAdminTopic,
  generateAdminQuestionExplanation,
  updateAdminQuestionExplanation
} from '../controllers/adminController.js';

import {
  createQuestionImage, extractQuestion, saveLibraryResource, deleteLibraryResource,
  uploadQuestionFile, uploadLibraryFile
} from '../controllers/examPrepMediaController.js';

import { getQuestionReports, resolveQuestionReport } from '../controllers/questionReportController.js';

import { getStudentPerformance } from '../controllers/studentProfileController.js';
import { requireAdminPassword } from '../utils/session.js';
import { getCandidateMessages, resolveCandidateMessage } from './supportRoutes.js';

const router = express.Router();
router.get('/pyq-papers', listManagedPapers);
router.put('/pyq-papers', requireAdminPassword, savePaper);
router.post('/pyq-papers/import', requireAdminPassword, async (req, res, next) => {
  try {
    if (req.body?.examId !== 'gate_cs') return res.status(400).json({ message: 'Choose the GATE CS / IT dashboard.' });
    const result = await importArchivePaper(req.body.year, req.body.set);
    if (!result) return res.status(400).json({ message: 'Choose a valid archived GATE paper.' });
    res.json(result);
  } catch (error) { next(error); }
});
router.post('/dashboards', requireAdminPassword, createExamDashboard);
router.put('/dashboards/:examId', requireAdminPassword, updateExamDashboard);
router.patch('/dashboards/:examId/visibility', requireAdminPassword, updateDashboardVisibility);
router.patch('/tests/:id', requireAdminPassword, editPublishedTest);

router.get('/question-reports', getQuestionReports);
router.patch('/question-reports/:id/resolve', requireAdminPassword, resolveQuestionReport);
router.get('/candidate-messages', getCandidateMessages);
router.patch('/candidate-messages/:examId/:id/resolve', requireAdminPassword, resolveCandidateMessage);

router.post('/question-images', requireAdminPassword, uploadQuestionFile, createQuestionImage);
router.post('/questions/extract', uploadQuestionFile, extractQuestion);
router.post('/library', requireAdminPassword, uploadLibraryFile, saveLibraryResource);
router.put('/library/:id', requireAdminPassword, uploadLibraryFile, saveLibraryResource);
router.delete('/library/:id', requireAdminPassword, deleteLibraryResource);

// Student Management & Performance Analytics
router.get('/students', getAllStudents);
router.get('/students/:userId/performance', getStudentPerformance);

// Exam Prep Question Bank Management
router.get('/questions', getAdminQuestions);
router.post('/questions', requireAdminPassword, createAdminQuestion);
router.post('/questions/bulk', requireAdminPassword, bulkCreateAdminQuestions);
router.post('/questions/generate-explanation', generateAdminQuestionExplanation);
router.patch('/questions/:id/explanation', requireAdminPassword, updateAdminQuestionExplanation);
router.patch('/questions/:id/importance', requireAdminPassword, setQuestionImportance);
router.put('/questions/:id', requireAdminPassword, updateAdminQuestion);
router.delete('/questions/bulk', requireAdminPassword, bulkDeleteAdminQuestions);
router.delete('/questions/:id', requireAdminPassword, deleteAdminQuestion);
router.get('/topics', getAdminTopics);
router.post('/topics', requireAdminPassword, addAdminTopic);

export default router;
