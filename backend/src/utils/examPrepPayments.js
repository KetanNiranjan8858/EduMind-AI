import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import db, { withTransaction } from '../config/db.js';
import { saveExamPrepTest } from './saveExamPrepTest.js';

export const paymentsEnabled = () => process.env.EXAM_PREP_PAYMENTS_ENABLED === 'true';
export const freeQuestions = 20;
export const questionPackages = [30, 60, 150, 300].map(questionCount => ({
  questionCount, amount: questionPricePaise(questionCount)
}));

export function questionPricePaise(questionCount) {
  if (!Number.isSafeInteger(questionCount) || questionCount < 1) {
    throw new RangeError('The question count must be a positive integer.');
  }
  return Math.ceil(questionCount / 3) * 100;
}

export function paymentConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  const mode = /^rzp_(test|live)_[a-zA-Z0-9]+$/.exec(keyId || '')?.[1];
  return mode && keySecret && webhookSecret && db.getStorageMode() === 'mysql'
    ? { keyId, keySecret, webhookSecret, mode }
    : null;
}

export function validSignature(payload, signature, secret) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(payload).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

export const validPaymentId = value => typeof value === 'string' && /^pay_[a-zA-Z0-9]{1,60}$/.test(value);

export async function razorpayRequest(config, path, body) {
  const result = await fetch('https://api.razorpay.com/v1' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Basic ' + Buffer.from(config.keyId + ':' + config.keySecret).toString('base64'),
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000)
  });
  if (!result.ok) {
    await result.body?.cancel();
    throw new Error('Razorpay request failed with status ' + result.status);
  }
  return result.json();
}

export function checkoutDetails(purchase, config) {
  return {
    id: purchase.id,
    orderId: purchase.razorpay_order_id,
    amount: purchase.amount_paise,
    questionCount: purchase.total_questions,
    currency: 'INR',
    keyId: config.keyId,
    testMode: config.mode === 'test'
  };
}

export async function createExamPurchase(config, userId, { questionCount, amount }) {
  const id = randomUUID();
  const order = await razorpayRequest(config, '/orders', {
    amount, currency: 'INR', receipt: id, partial_payment: false
  });
  if (typeof order.id !== 'string' || !/^order_[a-zA-Z0-9]{1,58}$/.test(order.id) ||
      order.amount !== amount || order.currency !== 'INR') {
    throw new Error('Razorpay returned an invalid order.');
  }
  const purchase = {
    id, razorpay_order_id: order.id, amount_paise: amount, total_questions: questionCount
  };
  await db.query(
    'INSERT INTO exam_prep_purchases (id, user_id, razorpay_order_id, payment_mode, amount_paise, total_questions) VALUES (?, ?, ?, ?, ?, ?)',
    [id, userId, order.id, config.mode, amount, questionCount]
  );
  return checkoutDetails(purchase, config);
}

export function capturedForPurchase(payment, purchase) {
  return validPaymentId(payment?.id) &&
    payment.order_id === purchase.razorpay_order_id && payment.status === 'captured' &&
    payment.currency === 'INR' && payment.amount === purchase.amount_paise &&
    payment.amount_refunded === 0;
}

export async function fulfillExamPurchase(purchase, payment) {
  if (!capturedForPurchase(payment, purchase)) return null;
  await initializeBalance(purchase.user_id);
  return withTransaction(async query => {
    const update = await query(
      'UPDATE exam_prep_purchases SET razorpay_payment_id = ?, paid_at = CURRENT_TIMESTAMP WHERE id = ? AND razorpay_payment_id IS NULL',
      [payment.id, purchase.id]
    );
    if (update.affectedRows) {
      await query('UPDATE exam_prep_question_balances SET remaining_questions = remaining_questions + ? WHERE user_id = ?',
        [purchase.total_questions, purchase.user_id]);
    } else {
      const [paid] = await query('SELECT razorpay_payment_id FROM exam_prep_purchases WHERE id = ?', [purchase.id]);
      if (paid?.razorpay_payment_id !== payment.id) return null;
    }
    return readQuestionBalance(purchase.user_id, query, true);
  });
}

async function initializeBalance(userId) {
  await db.query('INSERT IGNORE INTO exam_prep_question_balances (user_id, remaining_questions) VALUES (?, ?)',
    [userId, freeQuestions]);
}

async function readQuestionBalance(userId, query = db.query, lock = false) {
  const sql = 'SELECT remaining_questions FROM exam_prep_question_balances WHERE user_id = ?' + (lock ? ' FOR UPDATE' : '');
  const [balance] = await query(sql, [userId]);
  return balance.remaining_questions;
}

export async function getQuestionBalance(userId) {
  await initializeBalance(userId);
  return readQuestionBalance(userId);
}

export async function getSavedGeneration(id, userId, query = db.query) {
  const [test] = await query('SELECT * FROM exam_prep_tests WHERE id = ?', [id]);
  if (!test) return null;
  const { ownerId, generation, questions } = JSON.parse(test.questions_json);
  return ownerId === userId && generation ? { ...generation, questions, subjectIds: test.subject_ids } : null;
}

export async function spendQuestionBalance(draft) {
  const { quiz, ownerId } = draft;
  await initializeBalance(ownerId);
  return withTransaction(async query => {
    const existing = await getSavedGeneration(quiz.id, ownerId, query);
    if (existing) return { quiz: existing, remainingQuestions: await readQuestionBalance(ownerId, query, true) };
    const debit = await query(
      'UPDATE exam_prep_question_balances SET remaining_questions = remaining_questions - ? WHERE user_id = ? AND remaining_questions >= ?',
      [quiz.totalQuestions, ownerId, quiz.totalQuestions]
    );
    const remainingQuestions = await readQuestionBalance(ownerId, query, true);
    if (!debit.affectedRows) return { remainingQuestions, neededQuestions: quiz.totalQuestions };
    await saveExamPrepTest(query, { ...draft, rememberGeneration: true });
    return { quiz: { ...quiz, subjectIds: draft.subjectIds }, remainingQuestions };
  });
}
