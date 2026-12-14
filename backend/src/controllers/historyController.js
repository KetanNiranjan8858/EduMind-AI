import { supportedExam } from '../utils/examCatalog.js';
import { recordQuestionProgress, validProgressAnswer } from '../utils/questionProgress.js';
import { createHash, randomUUID } from 'node:crypto';
import { gradeAttempt } from '../utils/examScoring.js';
import db from '../config/db.js';
import { canAccessWorkspace, resourceNotFound } from '../utils/ownership.js';

export function isExamPrep({ category, workspaceId, quiz, title }) {
  if (category === 'examprep' || workspaceId === 'ws_gate_prep') return true;
  if (category === 'studio') return false;
  return supportedExam(quiz?.track) || Boolean(quiz?.subjectId) || Boolean(title?.toLowerCase().includes('gate'));
}

export async function getExamHistory(req, res) {
  try {
    const { workspaceId = 'ws_default', category = 'studio' } = req.query;
    if (!['studio', 'examprep'].includes(category)) {
      return res.status(400).json({ success: false, message: 'Unknown exam history category.' });
    }
    if (category === 'studio' && !await canAccessWorkspace(workspaceId, req.user.id)) return resourceNotFound(res);
    const history = await db.query(
      'SELECT * FROM exam_attempts WHERE user_id = ? ORDER BY submitted_at DESC',
      [req.user.id]
    );

    // Parse JSON fields if they are strings
    let parsed = history.map(item => {
      const quizObj = typeof item.quiz_json === 'string' ? JSON.parse(item.quiz_json) : (item.quiz_json || {});
      const userAnswersObj = typeof item.user_answers_json === 'string' ? JSON.parse(item.user_answers_json) : (item.user_answers_json || {});
      const questionTimesObj = typeof item.question_times_json === 'string' ? JSON.parse(item.question_times_json) : (item.question_times_json || {});

      const examPrep = isExamPrep({
        category: item.category, workspaceId: item.workspace_id, quiz: quizObj, title: item.quiz_title
      });

      return {
        ...item,
        category: examPrep ? 'examprep' : 'studio',
        quiz: quizObj,
        userAnswers: userAnswersObj,
        questionTimes: questionTimesObj
      };
    });

    parsed = parsed.filter(item => item.category === category && (
      category === 'examprep' || item.workspace_id === workspaceId
    ));

    return res.json({
      success: true,
      history: parsed
    });
  } catch (err) {
    console.error('[History API] Error getting exam history:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch exam history', error: err.message });
  }
}

export async function saveExamAttempt(req, res) {
  try {
    const {
      workspaceId = 'ws_default',
      quiz: submittedQuiz,
      userAnswers = {},
      questionTimes = {},
      timeTakenSeconds = 0,
      category = null
    } = req.body || {};
    const { id: userId, candidateId, email: userEmail, name: userName } = req.user;

    if (!submittedQuiz || !Array.isArray(submittedQuiz.questions)) {
      return res.status(400).json({ success: false, message: 'Quiz questions are required to save an attempt.' });
    }

    const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);
    if (!submittedQuiz.questions.every(isRecord) || !isRecord(userAnswers) || !isRecord(questionTimes) ||
        !Number.isSafeInteger(timeTakenSeconds) || timeTakenSeconds < 0 || timeTakenSeconds > 2147483647 ||
        (submittedQuiz.quizTitle != null && typeof submittedQuiz.quizTitle !== 'string')) {
      return res.status(400).json({ success: false, message: 'Invalid exam answers, questions or timing.' });
    }
    let quiz = { ...submittedQuiz };
    delete quiz.weeklyChallenge;
    const examPrep = isExamPrep({ category, workspaceId, quiz, title: quiz.quizTitle });
    const effectiveCategory = examPrep ? 'examprep' : 'studio';
    const effectiveWorkspaceId = examPrep ? 'ws_gate_prep' : workspaceId;
    let verifiedExamId;

    if (!await canAccessWorkspace(effectiveWorkspaceId, userId, { examPrep })) return resourceNotFound(res);

    if (examPrep && typeof quiz.id === 'string') {
      const [test] = await db.query('SELECT * FROM exam_prep_tests WHERE id = ?', [quiz.id]);
      if (test) {
        const payload = typeof test.questions_json === 'string' ? JSON.parse(test.questions_json) : test.questions_json;
        if (payload?.ownerId && payload.ownerId !== userId) return resourceNotFound(res);
        const questions = Array.isArray(payload) ? payload : payload?.questions;
        if (Array.isArray(questions)) {
          verifiedExamId = test.exam_id || 'gate_cs';
          quiz = { ...quiz, track: verifiedExamId, quizTitle: test.title, difficulty: test.difficulty, questions, weeklyChallenge: payload.weeklyChallenge };
        }
      }
    }

    const sessionId = typeof quiz.sessionId === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(quiz.sessionId) ? quiz.sessionId : null;
    const id = sessionId
      ? 'att_' + createHash('sha256').update(userId + '/' + sessionId).digest('hex').slice(0, 40)
      : 'att_' + Date.now() + '_' + randomUUID().slice(0, 8);
    const quizTitle = quiz.quizTitle || 'Practice Assessment';
    const difficulty = quiz.difficulty || 'Medium';
    const { totalQuestions, attemptedCount, correctCount, incorrectCount, accuracyPercentage, overallPercentage } =
      gradeAttempt(quiz.questions, userAnswers, questionTimes);

    let answersForProgress = userAnswers;
    let answeredAt = new Date();
    try {
      await db.query(
        `INSERT INTO exam_attempts (
          id, workspace_id, user_id, candidate_id, user_email, user_name,
          quiz_id, quiz_title, difficulty,
          total_questions, attempted_count, correct_count, incorrect_count,
          accuracy_percentage, overall_percentage, time_taken_seconds,
          quiz_json, user_answers_json, question_times_json, category
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          effectiveWorkspaceId,
          userId,
          candidateId,
          userEmail,
          userName,
          quiz.id || id,
          quizTitle,
          difficulty,
          totalQuestions,
          attemptedCount,
          correctCount,
          incorrectCount,
          accuracyPercentage,
          overallPercentage,
          timeTakenSeconds,
          JSON.stringify(quiz),
          JSON.stringify(userAnswers),
          JSON.stringify(questionTimes),
          effectiveCategory
        ]
      );
    } catch (error) {
      if (!sessionId || error.code !== 'ER_DUP_ENTRY') throw error;
      const [previous] = await db.query('SELECT * FROM exam_attempts WHERE id = ?', [id]);
      if (previous?.user_id !== userId || previous.quiz_id !== (quiz.id || id) ||
          previous.workspace_id !== effectiveWorkspaceId || previous.category !== effectiveCategory) {
        return res.status(409).json({ success: false, message: 'This session was already used for another attempt.' });
      }
      if (verifiedExamId) {
        const stored = previous.user_answers_json;
        answersForProgress = typeof stored === 'string' ? JSON.parse(stored) : stored;
        answeredAt = new Date(previous.submitted_at);
        const original = previous.quiz_json;
        quiz = typeof original === 'string' ? JSON.parse(original) : original;
      }
    }

    if (verifiedExamId && req.user.role === 'student') {
      const progressAnswers = new Map();
      quiz.questions.forEach((question, index) => {
        const questionId = question.dbQuestionId ?? question.id;
        const answer = answersForProgress?.[question.id ?? index + 1];
        if (typeof questionId === 'string' && validProgressAnswer(answer)) progressAnswers.set(questionId, answer);
      });
      await recordQuestionProgress(userId, verifiedExamId, progressAnswers, answeredAt);
    }

    return res.status(201).json({
      success: true,
      message: `Exam attempt saved to ${effectiveCategory === 'examprep' ? 'Exam Prep' : 'Studio'} history`,
      attemptId: id,
      candidateId,
      userId,
      category: effectiveCategory
    });
  } catch (err) {
    console.error('[History API] Error saving exam attempt:', err);
    return res.status(500).json({ success: false, message: 'Failed to save exam attempt', error: err.message });
  }
}

export async function deleteExamAttempt(req, res) {
  try {
    const { id } = req.params;
    const [attempt] = await db.query('SELECT * FROM exam_attempts WHERE id = ?', [id]);
    if (attempt?.user_id !== req.user.id) return resourceNotFound(res);
    await db.query('DELETE FROM exam_attempts WHERE id = ?', [id]);
    return res.json({
      success: true,
      message: 'Exam attempt deleted successfully'
    });
  } catch (err) {
    console.error('[History API] Error deleting exam attempt:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete exam attempt', error: err.message });
  }
}
