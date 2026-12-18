import db from '../config/db.js';
import { attemptExamId } from './examCatalog.js';
import { gradeAttempt } from './examScoring.js';
import { questionMetadata } from './questionMetadata.js';
import { userProfile } from './session.js';

export const adaptiveMinimum = 15;
export const rewardMilestone = 10_000;
const leaderboardSize = 15;

function topicKey(question) {
  const topic = question.topic?.trim().replace(/\s+/g, ' ').toLowerCase();
  return topic ? JSON.stringify([question.subject_id, topic]) : null;
}

export function validProgressAnswer(answer) {
  const validText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 255;
  return validText(answer) || (typeof answer === 'number' && Number.isFinite(answer)) ||
    (Array.isArray(answer) && answer.length > 0 && answer.length <= 6 && answer.every(validText));
}

function bankQuizQuestion(question) {
  return {
    id: question.id, question: question.question_text, correctAnswer: question.correct_answer,
    options: { A: question.option_a, B: question.option_b, C: question.option_c, D: question.option_d },
    difficulty: question.difficulty, ...questionMetadata(question)
  };
}

function hasBankAnswer(question, answer) {
  if (!validProgressAnswer(answer)) return false;
  if (question.questionType === 'NAT') return !Array.isArray(answer) && Number.isFinite(Number(answer));
  const options = Array.isArray(answer) ? answer : String(answer).split(',');
  return (question.questionType === 'MSQ' || options.length === 1) &&
    options.every(key => Boolean(question.options[key.trim().toUpperCase()]));
}

export async function loadProgressQuestions(examId, answers) {
  const bank = await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ? AND id IN (?)', [examId, [...answers.keys()]]);
  return bank.filter(question => answers.has(question.id)).map(bankQuizQuestion)
    .filter(question => hasBankAnswer(question, answers.get(question.id)));
}

export async function recordQuestionProgress(userId, examId, answers, answeredAt, validatedQuestions) {
  if (!answers.size) return;
  const questions = validatedQuestions ?? await loadProgressQuestions(examId, answers);
  const { reviewBreakdown } = gradeAttempt(questions, Object.fromEntries(answers));
  const rewardDay = new Date(Math.min(answeredAt.getTime(), Date.now()) + 330 * 60_000).toISOString().slice(0, 10);
  const rows = reviewBreakdown.map((answer, index) => [
    userId, examId, answer.questionId, Number(answer.isCorrect),
    questions[index].difficulty?.toLowerCase() === 'hard' ? 2 : 1, answeredAt, rewardDay
  ]);
  if (!rows.length) return;
  await db.query(
    `INSERT INTO exam_question_progress (user_id, exam_id, question_id, correct, coins, answered_at, rewarded_on)
     VALUES ? ON DUPLICATE KEY UPDATE coins = coins + IF(VALUES(rewarded_on) > rewarded_on, VALUES(coins), 0),
     rewarded_on = GREATEST(rewarded_on, VALUES(rewarded_on)),
     correct = IF(VALUES(answered_at) > answered_at, VALUES(correct), correct),
     answered_at = GREATEST(answered_at, VALUES(answered_at))`, [rows]
  );
}

const parseJson = value => typeof value === 'string' ? JSON.parse(value) : value;

export async function getAdaptiveTopics(userId, examId, bank) {
  const [scores, attempts] = await Promise.all([
    db.query('SELECT * FROM exam_question_progress WHERE user_id = ? AND exam_id = ?', [userId, examId]),
    db.query('SELECT * FROM exam_attempts WHERE user_id = ? ORDER BY submitted_at DESC', [userId])
  ]);
  const known = new Map(scores.map(row => [row.question_id, Boolean(Number(row.correct))]));
  const candidates = new Map(bank.map(question => [question.id, question]));
  for (const attempt of attempts) {
    const quiz = parseJson(attempt.quiz_json);
    if (attemptExamId(attempt, quiz) !== examId || !Array.isArray(quiz?.questions)) continue;
    const answers = parseJson(attempt.user_answers_json);
    quiz.questions.forEach((item, index) => {
      const id = item.dbQuestionId ?? item.id;
      if (known.has(id) || !candidates.has(id)) return;
      const question = bankQuizQuestion(candidates.get(id));
      const answer = answers?.[item.id ?? index + 1];
      if (hasBankAnswer(question, answer)) {
        const { correctCount } = gradeAttempt([question], { [id]: answer });
        known.set(id, Boolean(correctCount));
      }
    });
  }
  const totals = new Map();
  for (const [id, correct] of known) {
    const question = candidates.get(id);
    if (!question) continue;
    const key = topicKey(question);
    if (!key) continue;
    const total = totals.get(key) ?? { subjectId: question.subject_id, topic: question.topic, attempted: 0, correct: 0 };
    total.attempted++;
    total.correct += Number(correct);
    totals.set(key, total);
  }
  return [...totals.values()].filter(topic => topic.attempted >= adaptiveMinimum);
}

export function adaptiveOrder(questions, topics) {
  const weights = new Map(topics.map(({ subjectId, topic, correct, attempted }) =>
    [topicKey({ subject_id: subjectId, topic }), 1 + 4 * (1 - correct / attempted)]));
  const topicPositions = new Map();
  return questions.map(question => {
    const key = topicKey(question);
    const position = (topicPositions.get(key) || 0) + 1;
    topicPositions.set(key, position);
    return { question, order: position / (weights.get(key) ?? 1) };
  }).sort((a, b) => a.order - b.order).map(item => item.question);
}

export function rankCoinEarners(userId, totals, users) {
  const students = new Map(users.filter(user => userProfile(user).role === 'student')
    .map(user => [user.id, user.name?.trim() || 'Student']));
  const ranked = totals.filter(row => students.has(row.user_id) && Number(row.coins) > 0)
    .sort((a, b) => Number(b.coins) - Number(a.coins) || a.user_id.localeCompare(b.user_id));
  const rankedEntry = (row, index) => ({
    rank: index + 1, coins: Number(row.coins), you: row.user_id === userId,
    name: students.get(row.user_id)
  });
  const entries = ranked.slice(0, leaderboardSize).map(rankedEntry);
  const index = ranked.findIndex(row => row.user_id === userId);
  const viewer = index >= 0 ? rankedEntry(ranked[index], index) : null;
  return { coins: viewer?.coins ?? 0, rank: viewer?.rank ?? null, milestone: rewardMilestone, entries, viewer };
}

export async function getCoinLeaderboard(userId, examId) {
  const [totals, users] = await Promise.all([
    db.query('SELECT user_id, SUM(coins) AS coins FROM exam_question_progress WHERE exam_id = ? GROUP BY user_id', [examId]),
    db.query('SELECT id, name FROM users')
  ]);
  return rankCoinEarners(userId, totals, users);
}

export async function getStudentCoinTotal(userId, examId) {
  if (!examId) return 0;
  const [total] = await db.query('SELECT SUM(coins) AS coins FROM exam_question_progress WHERE user_id = ? AND exam_id = ?', [userId, examId]);
  return Number(total?.coins ?? 0);
}
