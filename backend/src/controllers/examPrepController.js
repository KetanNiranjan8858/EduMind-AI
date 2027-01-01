import { attemptExamId, customExam, dashboardAvailable, examName, isSscExam, SSC_CGL_SUBJECTS, SSC_CHSL_SUBJECTS, supportedExam } from '../utils/examCatalog.js';
import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'node:crypto';
import db from '../config/db.js';
import { imageUrl } from './examPrepMediaController.js';
import { questionMetadata } from '../utils/questionMetadata.js';
import { getPapers } from './pyqController.js';
import { resourceNotFound } from '../utils/ownership.js';
import { confirmAdminPassword } from '../utils/session.js';
import { questionIdentifiers, subjectCodes } from '../utils/questionIdentifiers.js';
import { leastUsedFirst, questionFrequency } from '../utils/questionFrequency.js';
import { testQuestionPool } from '../utils/testQuestionPool.js';
import { getPracticeActivity, isBankQuestionId } from './practiceActivityController.js';
import { isExamPrep } from './historyController.js';
import { getQuestionBalance, getSavedGeneration, paymentsEnabled, spendQuestionBalance } from '../utils/examPrepPayments.js';
import { saveExamPrepTest } from '../utils/saveExamPrepTest.js';
import { adaptiveMinimum, adaptiveOrder, getAdaptiveTopics, getCoinLeaderboard } from '../utils/questionProgress.js';

export async function getGenerationReadiness(req, res, next) {
  const { examId = 'gate_cs' } = req.query;
  if (!supportedExam(examId) || !dashboardAvailable(req, res, examId)) {
    if (res.headersSent) return;
    return res.status(400).json({ message: 'Choose a valid exam.' });
  }
  try {
    const bank = await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', [examId]);
    const topics = await getAdaptiveTopics(req.user.id, examId, bank);
    return res.json({ topics, minimum: adaptiveMinimum });
  } catch (error) { next(error); }
}

export async function listCoinLeaderboard(req, res, next) {
  const { examId = 'gate_cs' } = req.query;
  if (!supportedExam(examId)) return res.status(400).json({ message: 'Choose a valid exam.' });
  if (!dashboardAvailable(req, res, examId)) return;
  try {
    const [rewards, progress] = await Promise.all([
      getCoinLeaderboard(req.user.id, examId),
      db.query('SELECT * FROM exam_question_progress WHERE user_id = ? AND exam_id = ?', [req.user.id, examId])
    ]);
    return res.json({ ...rewards, answered: progress.map(row => ({ id: row.question_id, correct: Boolean(Number(row.correct)) })) });
  }
  catch (error) { next(error); }
}

function shuffle(questions) {
  for (let index = questions.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [questions[index], questions[swap]] = [questions[swap], questions[index]];
  }
  return questions;
}

async function getQuestionFrequency(userId, examId, recentIds) {
  const [history, practice, generated] = await Promise.all([
    db.query('SELECT * FROM exam_attempts WHERE user_id = ? ORDER BY submitted_at DESC', [userId]),
    getPracticeActivity(userId),
    db.query(`SELECT JSON_EXTRACT(questions_json, '$.questions[*].dbQuestionId') AS question_ids
      FROM exam_prep_tests WHERE exam_id = ? AND JSON_UNQUOTE(JSON_EXTRACT(questions_json, '$.ownerId')) = ?`, [examId, userId])
  ]);
  const attempts = [];
  for (const attempt of history) {
    const quiz = typeof attempt.quiz_json === 'string' ? JSON.parse(attempt.quiz_json) : attempt.quiz_json;
    if (attemptExamId(attempt, quiz) !== examId || !Array.isArray(quiz?.questions) ||
      !isExamPrep({ category: attempt.category, workspaceId: attempt.workspace_id, quiz, title: attempt.quiz_title })) continue;
    const answers = typeof attempt.user_answers_json === 'string' ? JSON.parse(attempt.user_answers_json) : attempt.user_answers_json;
    attempts.push({ id: attempt.id, quiz, userAnswers: answers });
  }
  return questionFrequency({
    attempts, recentIds, practice: practice.filter(run => (run.examId || 'gate_cs') === examId),
    generated: generated.map(row => {
      const ids = typeof row.question_ids === 'string' ? JSON.parse(row.question_ids) : row.question_ids;
      return Array.isArray(ids) ? ids : [];
    })
  });
}

function readTestPayload(test) {
  const stored = typeof test.questions_json === 'string' ? JSON.parse(test.questions_json) : test.questions_json;
  return Array.isArray(stored) ? { ownerId: null, questions: stored } : (stored || { ownerId: null, questions: [] });
}

function formatTimedQuestion(question, number, examId, codes) {
  return {
    id: number,
    dbQuestionId: question.id,
    examId,
    subjectId: question.subject_id,
    subjectName: question.subject_name,
    ...questionIdentifiers(question, codes),
    topic: question.topic,
    difficulty: question.difficulty,
    ...questionMetadata(question),
    imageUrl: imageUrl(question.image_name),
    question: question.question_text,
    options: { A: question.option_a, B: question.option_b, C: question.option_c, D: question.option_d },
    correctAnswer: question.correct_answer,
    explanation: question.explanation
  };
}

export async function startPyqPaper(req, res, next) {
  const { examId = 'gate_cs', year, set } = req.body || {};
  if (!supportedExam(examId) || !Number.isInteger(year) || year < 1900 || year > 2099 ||
      typeof set !== 'string' || !set.trim() || set.length > 50) {
    return res.status(400).json({ message: 'Choose an exam, year and set.' });
  }
  if (!dashboardAvailable(req, res, examId)) return;
  const ownerId = req.user.id;
  try {
    const paper = (await getPapers(examId)).get(year + ':' + set.trim().toLowerCase());
    if (!paper?.complete || !paper.published) {
      return res.status(404).json({ message: 'This full paper is not available yet.' });
    }
    const { questionCount: totalQuestions, timeLimitMinutes } = paper;
    const title = (examId === 'gate_cs' ? 'GATE' : examName(examId)) + ' ' + year + ' ' + paper.set + ' (PYQ)';
    const codes = await db.getQuestionSubjectCodes(paper.questions.map(({ question }) => question.subject_id));
    let questions = paper.questions.map(({ question, number }) => formatTimedQuestion(question, number, examId, codes));
    // A bank edit starts a new snapshot so existing attempts retain the original answer key.
    const id = 'test_pyq_' + createHash('sha256').update(JSON.stringify([
      ownerId, examId, year, paper.set, timeLimitMinutes, questions
    ])).digest('hex').slice(0, 48);
    const quiz = {
      id, track: examId, examId, quizTitle: title, title, subject: examName(examId), subjectIds: 'all',
      difficulty: 'Mixed', totalQuestions, timeLimitMinutes, isPrivate: true, pyqPaper: { year, set: paper.set }
    };
    const [saved] = await db.query('SELECT * FROM exam_prep_tests WHERE id = ?', [id]);
    if (saved) {
      const payload = readTestPayload(saved);
      if (payload.ownerId !== ownerId) return resourceNotFound(res);
      return res.json({ success: true, quiz: { ...quiz, questions: payload.questions } });
    }
    try {
      await db.query(
        'INSERT INTO exam_prep_tests (id, exam_id, title, subject_ids, difficulty, total_questions, time_limit_minutes, questions_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [id, examId, title, 'all', quiz.difficulty, totalQuestions, timeLimitMinutes, JSON.stringify({ ownerId, questions })]
      );
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      const [existing] = await db.query('SELECT * FROM exam_prep_tests WHERE id = ?', [id]);
      if (!existing) throw error;
      const savedPaper = readTestPayload(existing);
      if (savedPaper.ownerId !== ownerId) return resourceNotFound(res);
      questions = savedPaper.questions;
    }
    return res.json({ success: true, quiz: { ...quiz, questions } });
  } catch (error) { next(error); }
}

function currentChallengeWeek(now = Date.now()) {
  const date = new Date(now + (5 * 60 + 30) * 60_000);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export const GATE_SUBJECTS_METADATA = [
  { id: 'all', name: 'All Subjects (Full GATE Syllabus)', shortName: 'Full Syllabus', icon: 'layers', color: 'rose' },
  { id: 'math', name: 'Engineering & Discrete Mathematics', shortName: 'Mathematics', icon: 'sigma', color: 'purple' },
  { id: 'dl', name: 'Digital Logic', shortName: 'Digital Logic', icon: 'cpu', color: 'amber' },
  { id: 'coa', name: 'Computer Organization & Architecture', shortName: 'COA', icon: 'server', color: 'orange' },
  { id: 'ds', name: 'Programming & Data Structures', shortName: 'Data Structures', icon: 'code', color: 'emerald' },
  { id: 'algo', name: 'Algorithms', shortName: 'Algorithms', icon: 'git-branch', color: 'cyan' },
  { id: 'toc', name: 'Theory of Computation', shortName: 'TOC', icon: 'binary', color: 'indigo' },
  { id: 'cd', name: 'Compiler Design', shortName: 'Compiler Design', icon: 'terminal', color: 'violet' },
  { id: 'os', name: 'Operating Systems', shortName: 'OS', icon: 'activity', color: 'rose' },
  { id: 'dbms', name: 'Database Management Systems', shortName: 'DBMS', icon: 'database', color: 'blue' },
  { id: 'cn', name: 'Computer Networks', shortName: 'Networks', icon: 'network', color: 'teal' },
  { id: 'aptitude', name: 'Quantitative Aptitude', shortName: 'Aptitude', icon: 'sigma', color: 'emerald' }
];

export function examSubjects(examId) {
  if (examId === 'ssc_cgl') return SSC_CGL_SUBJECTS;
  return customExam(examId)?.subjects || (examId === 'ssc_chsl' ? SSC_CHSL_SUBJECTS : GATE_SUBJECTS_METADATA);
}

/**
 * GET /api/examprep/questions
 * Retrieve questions from the database bank
 */
export async function getExamPrepQuestions(req, res) {
  try {
    const { subjectId, examId = 'gate_cs', difficulty, limit } = req.query;

    if (!supportedExam(examId) || [subjectId, difficulty, limit].some(value => value !== undefined && typeof value !== 'string')) {
      return res.status(400).json({ success: false, message: 'Invalid question library filters.' });
    }
    if (!dashboardAvailable(req, res, examId)) return;
    let rows = await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', [examId]);

    if (subjectId && subjectId !== 'all') {
      const allowedSubjectIds = subjectId.split(',').map(s => s.trim());
      rows = rows.filter(q => allowedSubjectIds.includes(q.subject_id));
    }

    if (difficulty && difficulty !== 'all') {
      rows = rows.filter(q => q.difficulty?.toLowerCase() === difficulty.toLowerCase());
    }

    rows.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    if (limit) {
      const numLimit = Math.max(1, parseInt(limit, 10) || 100);
      rows = rows.slice(0, numLimit);
    }

    // Format for client
    const codes = await db.getQuestionSubjectCodes(rows.map(question => question.subject_id));
    const formatted = rows.map(q => ({
      id: q.id,
      examId: q.exam_id,
      subjectId: q.subject_id,
      subjectName: q.subject_name,
      ...questionIdentifiers(q, codes),
      topic: q.topic,
      difficulty: q.difficulty,
      ...questionMetadata(q),
      question: q.question_text,
      imageUrl: imageUrl(q.image_name),
      options: {
        A: q.option_a,
        B: q.option_b,
        C: q.option_c,
        D: q.option_d
      },
      correctAnswer: q.correct_answer,
      explanation: q.explanation,
      createdAt: q.created_at
    }));

    return res.json({
      success: true,
      count: formatted.length,
      questions: formatted
    });
  } catch (err) {
    console.error('[ExamPrep API] Error fetching questions:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to fetch exam prep questions' });
  }
}

/**
 * GET /api/examprep/subjects
 * Retrieve official subject list with live database question counts
 */
export async function getExamPrepSubjects(req, res) {
  try {
    const { examId = 'gate_cs' } = req.query;
    if (!supportedExam(examId)) return res.status(400).json({ success: false, message: 'Unknown exam.' });
    if (!dashboardAvailable(req, res, examId)) return;
    const questions = await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', [examId]);

    const countsBySubject = {};
    for (const q of questions) {
      countsBySubject[q.subject_id] = (countsBySubject[q.subject_id] || 0) + 1;
    }

    const catalog = examSubjects(examId);
    const codes = await db.getQuestionSubjectCodes(catalog.filter(s => s.id !== 'all' && countsBySubject[s.id]).map(s => s.id));
    const subjects = catalog.map(sub => {
      const questionCount = sub.id === 'all'
        ? questions.length
        : (countsBySubject[sub.id] || 0);

      return {
        ...sub,
        subjectCode: codes.get(sub.id) || subjectCodes[sub.id],
        questionCount
      };
    });

    return res.json({
      success: true,
      totalQuestions: questions.length,
      subjects
    });
  } catch (err) {
    console.error('[ExamPrep API] Error fetching subjects:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to fetch subjects' });
  }
}

/**
 * POST /api/examprep/generate
 * Generate custom CBT test from database questions and persist to exam_prep_tests
 */
export async function generateExamPrepTest(req, res) {
  try {
    const {
      subjectIds = ['all'],
      difficulty = 'Mixed',
      topic,
      questionCount = 20,
      sourceTestId,
      timeLimitMinutes = null,
      examId = 'gate_cs',
      publish = false,
      weeklyQuestionIds,
      recentAttemptedIds = [],
      repeatMode,
      generationId,
      selectionMode = 'normal'
    } = req.body;
    if (!supportedExam(examId) || !Array.isArray(subjectIds)) {
      return res.status(400).json({ success: false, message: 'Choose a valid exam and subject list.' });
    }
    if (!dashboardAvailable(req, res, examId)) return;
    if (topic !== undefined && (typeof topic !== 'string' || !topic.trim() || topic.length > 120)) {
      return res.status(400).json({ success: false, message: 'Choose a valid question topic.' });
    }
    const level = ['Easy', 'Medium', 'Hard', 'Mixed'].find(name => name.toLowerCase() === String(difficulty).toLowerCase());
    if (!level) return res.status(400).json({ success: false, message: 'Choose Easy, Medium, Hard, or Mixed.' });
    const weekly = weeklyQuestionIds !== undefined;
    if (sourceTestId !== undefined && (examId !== 'ssc_cgl' || publish || weekly ||
        typeof sourceTestId !== 'string' || !sourceTestId.trim() || sourceTestId.length > 64)) {
      return res.status(400).json({ message: 'Choose an SSC CGL test for personal practice.' });
    }
    if (!['normal', 'analytics'].includes(selectionMode) || (selectionMode === 'analytics' && (weekly || publish === true))) {
      return res.status(400).json({ message: 'Choose a valid mock generation mode.' });
    }
    if ((publish === true || weekly) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Administrator access is required to publish a mock test.' });
    }
    if ((publish === true || weekly) && !(await confirmAdminPassword(req, res))) return;
    const requestedTitle = publish === true && !weekly ? req.body.testTitle : undefined;
    if (requestedTitle !== undefined && (typeof requestedTitle !== 'string' || requestedTitle.trim().length > 255)) {
      return res.status(400).json({ success: false, message: 'Enter a test title of up to 255 characters.' });
    }
    if (weekly && (publish !== true || !Array.isArray(weeklyQuestionIds)
      || weeklyQuestionIds.length < 1 || weeklyQuestionIds.length > 10
      || weeklyQuestionIds.some(id => typeof id !== 'string' || !id)
      || new Set(weeklyQuestionIds).size !== weeklyQuestionIds.length
      || !Number.isInteger(Number(timeLimitMinutes)) || Number(timeLimitMinutes) < 1 || Number(timeLimitMinutes) > 30)) {
      return res.status(400).json({ success: false, message: 'Choose 1 to 10 distinct questions and a time limit from 1 to 30 minutes.' });
    }
    const ownerId = publish === true ? null : req.user.id;
    const usesBalance = Boolean(ownerId && req.user.role !== 'admin' && paymentsEnabled());
    if (usesBalance && db.getStorageMode() !== 'mysql') {
      return res.status(503).json({ success: false, message: 'Question balances are temporarily unavailable.' });
    }
    if (!weekly && (!Number.isInteger(Number(questionCount)) || Number(questionCount) < 1 || Number(questionCount) > 100)) {
      return res.status(400).json({ success: false, message: 'Choose between 1 and 100 questions.' });
    }
    if (timeLimitMinutes != null &&
        (!Number.isInteger(Number(timeLimitMinutes)) || Number(timeLimitMinutes) < 1 || Number(timeLimitMinutes) > 300)) {
      return res.status(400).json({ success: false, message: 'Choose a time limit between 1 and 300 minutes.' });
    }
    if (ownerId && (!Array.isArray(recentAttemptedIds) || recentAttemptedIds.length > 5000 || !recentAttemptedIds.every(isBankQuestionId) ||
      (repeatMode !== undefined && !['limited', 'full'].includes(repeatMode)))) {
      return res.status(400).json({ success: false, message: 'Invalid practice preferences.' });
    }
    const validGenerationId = typeof generationId === 'string' && /^[a-f0-9-]{36}$/i.test(generationId);
    if (usesBalance && !validGenerationId) {
      return res.status(400).json({ success: false, message: 'Refresh Exam Prep to generate a test with your question balance.' });
    }
    const testId = usesBalance
      ? 'test_' + createHash('sha256').update(ownerId + ':' + generationId).digest('hex').slice(0, 48)
      : `test_${Date.now()}_${uuidv4().slice(0, 8)}`;
    if (usesBalance) {
      const quiz = await getSavedGeneration(testId, ownerId);
      if (quiz) return res.json({ success: true, quiz, remainingQuestions: await getQuestionBalance(ownerId) });
    }
    const weeklyChallenge = weekly ? { week: currentChallengeWeek() } : undefined;

    let pool = await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', [examId]);
    if (sourceTestId !== undefined) {
      const [source] = await db.query('SELECT * FROM exam_prep_tests WHERE id = ?', [sourceTestId]);
      if (!source || source.exam_id !== examId || source.id.startsWith('test_pyq_')) return resourceNotFound(res);
      const payload = readTestPayload(source);
      if (payload.ownerId && payload.ownerId !== ownerId) return resourceNotFound(res);
      pool = testQuestionPool(pool, payload.questions, examId);
      if (!pool.length) {
        return res.status(404).json({ message: 'This test has no questions left in the practice bank.' });
      }
    }

    const isAll = subjectIds.includes('all') || subjectIds.length === 0;
    if (!isAll) {
      pool = pool.filter(q => subjectIds.includes(q.subject_id));
    }

    if (topic) {
      const selectedTopic = topic.trim().toLowerCase();
      pool = pool.filter(question => question.topic?.trim().toLowerCase() === selectedTopic);
    }

    if (pool.length === 0) {
      return res.status(404).json({ success: false, message: 'No questions found matching criteria.' });
    }

    let selected;
    let repeatSummary;
    if (weekly) {
      const questionsById = new Map(pool.map(question => [question.id, question]));
      selected = weeklyQuestionIds.map(id => questionsById.get(id));
      if (selected.some(question => !question)) {
        return res.status(400).json({ success: false, message: 'Every selected question must be in the selected exam’s question bank.' });
      }
    } else {
      const candidates = level === 'Mixed'
        ? [...pool]
        : pool.filter(question => question.difficulty?.toLowerCase() === level.toLowerCase());
      if (!candidates.length) {
        return res.status(404).json({ success: false, message: 'No ' + level + ' questions match this selection. Choose Mixed or another level.' });
      }
      const count = Math.min(Math.max(1, Math.trunc(Number(questionCount)) || 10), candidates.length);
      let adaptiveTopics = [];
      if (selectionMode === 'analytics') {
        adaptiveTopics = await getAdaptiveTopics(ownerId, examId, pool);
        const ready = candidates.some(question => adaptiveTopics.some(topic =>
          question.subject_id === topic.subjectId && question.topic?.trim().toLowerCase() === topic.topic?.trim().toLowerCase()));
        if (!ready) {
          return res.status(400).json({ message: 'Attempt at least 15 different questions in a topic in this selection to unlock analytics mode.' });
        }
      }
      shuffle(candidates);
      if (!ownerId) {
        selected = candidates.slice(0, count);
      } else {
        const frequency = await getQuestionFrequency(ownerId, examId, recentAttemptedIds);
        const fresh = candidates.filter(question => !frequency.answered.has(question.id));
        const repeats = candidates.filter(question => frequency.answered.has(question.id));
        const recommendedCount = Math.min(count, Math.floor(fresh.length * 100 / 70));
        const requiredRepeats = Math.max(0, count - fresh.length);
        if (recommendedCount < count && repeatMode !== 'full' && (repeatMode !== 'limited' || !recommendedCount)) {
          return res.json({ success: true, repeatReview: { questionCount: count, repeatCount: requiredRepeats, recommendedCount } });
        }
        const size = repeatMode === 'limited' ? recommendedCount : count;
        const repeatCount = Math.max(0, size - fresh.length);
        repeatSummary = { newCount: size - repeatCount, repeatCount };
        const pick = (pool, amount) => {
          if (!amount) return [];
          if (amount >= pool.length) return pool;
          const weighted = adaptiveTopics.length ? adaptiveOrder(pool, adaptiveTopics) : pool;
          return leastUsedFirst(weighted, frequency).slice(0, amount);
        };
        selected = shuffle([...pick(fresh, size - repeatCount), ...pick(repeats, repeatCount)]);
      }
    }

    const count = selected.length;
    const subjectNames = Array.from(new Set(selected.map(q => q.subject_name)));
    const calculatedTime = timeLimitMinutes
      ? Number(timeLimitMinutes)
      : examId === 'ssc_cgl' ? Math.max(1, Math.ceil(count * 0.6)) : Math.max(15, Math.round(count * 2.5));

    const title = sourceTestId ? 'SSC CGL practice · ' + (subjectNames.length > 1 ? 'Mixed subjects' : subjectNames[0]) + ' (' + count + ' questions)'
      : customExam(examId) && !weekly ? examName(examId) + ': ' + (isAll ? 'Mock Test' : subjectNames.join(', ')) + ' (' + count + ' Questions)'
      : isSscExam(examId) && !weekly ? examName(examId) + ': ' + (isAll ? 'Tier I Mock' : subjectNames.join(', ')) + ' (' + count + ' Questions)' : weekly ? 'Weekly PYQ Challenge (' + weeklyChallenge.week + ')'
      : isAll || subjectNames.length > 3
        ? 'GATE CS/IT: Generated Mock Assessment (' + count + ' Questions)'
        : 'GATE CS: ' + subjectNames.join(', ') + ' (' + count + ' Questions)';

    const codes = await db.getQuestionSubjectCodes(selected.map(question => question.subject_id));
    const questionsFormatted = selected.map((question, index) => formatTimedQuestion(question, index + 1, examId, codes));

    const quiz = {
      id: testId,
      track: examId,
      isPrivate: Boolean(ownerId),
      weeklyChallenge,
      repeatSummary,
      selectionMode,
      subject: isAll && !sourceTestId ? (customExam(examId)?.name || (isSscExam(examId) ? examName(examId) + ' Tier I' : 'GATE CS/IT Full Syllabus')) : subjectNames.join(', '),
      quizTitle: requestedTitle?.trim() || title.slice(0, 255),
      difficulty: weekly ? 'Mixed' : level,
      totalQuestions: count,
      timeLimitMinutes: calculatedTime,
      description: `EduMind practice test across ${subjectNames.length} subjects. Timed under CBT conditions.`,
      topics: Array.from(new Set(selected.map(q => q.topic))).filter(Boolean).slice(0, 8),
      questions: questionsFormatted,
      generatedAt: Date.now()
    };

    const draft = {
      quiz, ownerId,
      subjectIds: weekly || sourceTestId ? [...new Set(selected.map(question => question.subject_id))].join(',') : isAll ? 'all' : subjectIds.join(',')
    };
    if (usesBalance) {
      try {
        const result = await spendQuestionBalance(draft);
        if (result.quiz) return res.json({ success: true, ...result });
        const quiz = await getSavedGeneration(testId, ownerId);
        if (quiz) return res.json({ success: true, quiz, remainingQuestions: await getQuestionBalance(ownerId) });
        return res.json({ success: true, insufficientQuestions: result });
      } catch (error) {
        console.error('[Exam Prep Payments] Could not debit question balance:', error.code || error.name);
        return res.status(503).json({ success: false, message: 'Could not save the test with your question balance. Please try again.' });
      }
    }
    try {
      await saveExamPrepTest(db.query, draft);
    } catch (dbErr) {
      console.warn('[ExamPrep API] Could not persist generated test to DB:', dbErr.code || dbErr.name);
      return res.status(500).json({ success: false, message: 'Could not save the generated test.' });
    }

    return res.json({
      success: true,
      quiz
    });
  } catch (err) {
    console.error('[ExamPrep API] Error generating test:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to generate test' });
  }
}

/**
 * GET /api/examprep/tests
 * Retrieve past generated tests
 */
export async function getExamPrepTests(req, res) {
  try {
    const { examId = 'gate_cs' } = req.query;
    if (!supportedExam(examId)) return res.status(400).json({ success: false, message: 'Unknown exam.' });
    if (!dashboardAvailable(req, res, examId)) return;
    const tests = await db.query('SELECT * FROM exam_prep_tests WHERE exam_id = ?', [examId]);
    // MySQL stores created_at to the second. Break ties with the millisecond
    // generation time, including older mocks that kept it in their ID.
    const visible = tests.filter(test => !test.id.startsWith('test_pyq_')).map(test => {
      const payload = readTestPayload(test);
      const generatedAt = payload.generation?.generatedAt ?? Number(/^test_(\d{13})_/.exec(test.id)?.[1] || 0);
      return { ...payload, test, created: new Date(test.created_at).getTime() || 0, generatedAt };
    }).filter(({ ownerId }) => !ownerId || ownerId === req.userId)
      .sort((a, b) => b.created - a.created || b.generatedAt - a.generatedAt);
    const codes = await db.getQuestionSubjectCodes(visible.flatMap(({ questions }) =>
      (questions || []).filter(question => question.dbQuestionId).map(question => question.subjectId)));
    return res.json({
      success: true,
      tests: visible.map(({ test: t, questions, ownerId, weeklyChallenge }) => ({
        id: t.id,
        examId: t.exam_id,
        title: t.title,
        subjectIds: t.subject_ids,
        difficulty: t.difficulty,
        totalQuestions: t.total_questions,
        timeLimitMinutes: t.time_limit_minutes,
        questions: (questions || []).map(question => question.dbQuestionId && !question.questionCode ? {
          ...question, ...questionIdentifiers({ id: question.dbQuestionId, subject_id: question.subjectId }, codes)
        } : question),
        isPrivate: Boolean(ownerId),
        weeklyChallenge,
        createdAt: t.created_at
      }))
    });
  } catch (err) {
    console.error('[ExamPrep API] Error getting tests:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to fetch tests' });
  }
}

// A published paper stores a snapshot. Only refresh it on explicit admin request.
export async function editPublishedTest(req, res, next) {
  const { examId, title, timeLimitMinutes, refreshQuestions = false } = req.body || {};
  if (!supportedExam(examId) || typeof title !== 'string' || !title.trim() || title.trim().length > 255 ||
      !Number.isInteger(timeLimitMinutes) || timeLimitMinutes < 1 || timeLimitMinutes > 300 ||
      typeof refreshQuestions !== 'boolean') {
    return res.status(400).json({ message: 'Enter a title and a duration from 1 to 300 minutes.' });
  }
  try {
    const [test] = await db.query('SELECT * FROM exam_prep_tests WHERE id = ?', [req.params.id]);
    if (!test || test.exam_id !== examId) return resourceNotFound(res);
    const payload = readTestPayload(test);
    if (payload.ownerId) return resourceNotFound(res);
    if (payload.weeklyChallenge && timeLimitMinutes > 30) {
      return res.status(400).json({ message: 'Weekly challenges can last up to 30 minutes.' });
    }
    if (refreshQuestions) {
      const bank = await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', [examId]);
      const byId = new Map(bank.map(q => [q.id, q]));
      const rows = payload.questions.map(q => byId.get(q.dbQuestionId));
      if (!rows.length || rows.some(q => !q)) {
        return res.status(409).json({ message: 'Some questions are no longer in the bank. Uncheck the refresh option to keep the original questions.' });
      }
      const codes = await db.getQuestionSubjectCodes(rows.map(q => q.subject_id));
      payload.questions = rows.map((q, index) => formatTimedQuestion(q, index + 1, examId, codes));
    }
    const result = await db.query(
      'UPDATE exam_prep_tests SET title = ?, time_limit_minutes = ?, questions_json = ? WHERE id = ? AND exam_id = ?',
      [title.trim(), timeLimitMinutes, JSON.stringify(payload), test.id, examId]);
    if (!result.affectedRows) return resourceNotFound(res);
    return res.json({ success: true });
  } catch (error) { next(error); }
}

/**
 * DELETE /api/examprep/tests/:id
 * Delete a mock test from the database
 */
export async function deleteExamPrepTest(req, res) {
  try {
    const { id } = req.params;
    const [test] = await db.query('SELECT * FROM exam_prep_tests WHERE id = ?', [id]);
    if (!test) return resourceNotFound(res);
    const { ownerId } = readTestPayload(test);
    if (ownerId ? ownerId !== req.user.id : req.user.role !== 'admin') return resourceNotFound(res);
    if (!ownerId && !(await confirmAdminPassword(req, res))) return;
    await db.query('DELETE FROM exam_prep_tests WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Mock test deleted successfully' });
  } catch (err) {
    console.error('[ExamPrep API] Error deleting test:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to delete test' });
  }
}
