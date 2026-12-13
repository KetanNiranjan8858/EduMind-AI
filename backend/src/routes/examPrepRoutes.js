import { getExamDashboard, listCustomExamDashboards } from '../controllers/examDashboardController.js';
import express from 'express';
import {
  getExamPrepQuestions,
  getExamPrepSubjects,
  generateExamPrepTest,
  getExamPrepTests,
  deleteExamPrepTest
} from '../controllers/examPrepController.js';

import { getQuestionImage, getLibraryResources, getLibraryPage } from '../controllers/examPrepMediaController.js';
import { listPracticeActivity, savePracticeActivity } from '../controllers/practiceActivityController.js';
import { createQuestionReport } from '../controllers/questionReportController.js';
import { requireUser } from '../utils/session.js';

const router = express.Router();
router.get('/dashboards', listCustomExamDashboards);
router.get('/dashboards/:examId', getExamDashboard);

router.get('/images/:file', getQuestionImage);
router.get('/library', requireUser, getLibraryResources);
router.get('/library/:id/pages/:page', requireUser, getLibraryPage);
router.get('/questions', getExamPrepQuestions);
router.post('/questions/:id/reports', createQuestionReport);
router.get('/subjects', getExamPrepSubjects);
router.get('/practice-activity', requireUser, listPracticeActivity);
router.post('/practice-activity', requireUser, savePracticeActivity);
router.post('/generate', requireUser, generateExamPrepTest);
router.post('/tests/generate', requireUser, generateExamPrepTest);
router.get('/tests', getExamPrepTests);
router.delete('/tests/:id', requireUser, deleteExamPrepTest);

export default router;
