import { getExamDashboard, listCustomExamDashboards } from '../controllers/examDashboardController.js';
import express from 'express';
import {
  getExamPrepQuestions,
  getExamPrepSubjects,
  generateExamPrepTest,
  startPyqPaper,
  getExamPrepTests,
  deleteExamPrepTest,
  getGenerationReadiness,
  listCoinLeaderboard
} from '../controllers/examPrepController.js';

import { getQuestionImage, getLibraryResources, getLibraryPage } from '../controllers/examPrepMediaController.js';
import { listPracticeActivity, savePracticeActivity } from '../controllers/practiceActivityController.js';
import { syncBookmarks } from '../controllers/bookmarkController.js';
import { createQuestionReport } from '../controllers/questionReportController.js';
import { requireUser } from '../utils/session.js';
import { listPublishedPapers } from '../controllers/pyqController.js';

const router = express.Router();
const loadViewer = (req, res, next) => req.userId ? requireUser(req, res, next) : next();
router.get('/dashboards', loadViewer, listCustomExamDashboards);
router.get('/dashboards/:examId', loadViewer, getExamDashboard);

router.get('/images/:file', getQuestionImage);
router.get('/library', requireUser, getLibraryResources);
router.get('/library/:id/pages/:page', requireUser, getLibraryPage);
router.get('/questions', loadViewer, getExamPrepQuestions);
router.post('/questions/:id/reports', createQuestionReport);
router.get('/subjects', loadViewer, getExamPrepSubjects);
router.get('/practice-activity', requireUser, listPracticeActivity);
router.post('/practice-activity', requireUser, savePracticeActivity);
router.post('/bookmarks/sync', requireUser, syncBookmarks);
router.get('/generation-readiness', requireUser, getGenerationReadiness);
router.get('/leaderboard', requireUser, listCoinLeaderboard);
router.post('/generate', requireUser, generateExamPrepTest);
router.get('/pyq-papers', requireUser, listPublishedPapers);
router.post('/pyq-papers/start', requireUser, startPyqPaper);
router.post('/tests/generate', requireUser, generateExamPrepTest);
router.get('/tests', loadViewer, getExamPrepTests);
router.delete('/tests/:id', requireUser, deleteExamPrepTest);

export default router;
