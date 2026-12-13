import { createExamDashboard, updateDashboardVisibility, updateExamDashboard } from '../controllers/examDashboardController.js';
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
router.post('/dashboards', requireAdminPassword, createExamDashboard);
router.put('/dashboards/:examId', requireAdminPassword, updateExamDashboard);
router.patch('/dashboards/:examId/visibility', requireAdminPassword, updateDashboardVisibility);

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
