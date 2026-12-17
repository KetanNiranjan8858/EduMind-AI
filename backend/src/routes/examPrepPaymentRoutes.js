import express from 'express';
import db from '../config/db.js';
import { requireUser } from '../utils/session.js';
import {
  capturedForPurchase, checkoutDetails, createExamPurchase, freeQuestions, fulfillExamPurchase,
  getQuestionBalance, paymentConfig, paymentsEnabled, questionPackages, razorpayRequest, validPaymentId, validSignature
} from '../utils/examPrepPayments.js';

const router = express.Router();

function paymentRoute(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      console.error('[Exam Prep Payments] Request failed:', error.code || error.name);
      res.status(503).json({ success: false, message: 'Payment confirmation is temporarily unavailable. Check the payment status again before paying.' });
    }
  };
}

router.get('/', requireUser, paymentRoute(async (req, res) => {
  const enabled = paymentsEnabled() && req.user.role !== 'admin';
  const config = paymentConfig();
  const pending = config ? await db.query(
    'SELECT id, razorpay_order_id, amount_paise, total_questions FROM exam_prep_purchases WHERE user_id = ? AND payment_mode = ? AND paid_at IS NULL ORDER BY created_at DESC LIMIT 20',
    [req.user.id, config.mode]
  ) : [];
  const remainingQuestions = enabled && db.getStorageMode() === 'mysql' ? await getQuestionBalance(req.user.id) : null;
  res.json({ enabled, available: Boolean(config), freeQuestions, remainingQuestions, packages: questionPackages,
    pending: pending.map(purchase => checkoutDetails(purchase, config)) });
}));

router.post('/orders', requireUser, paymentRoute(async (req, res) => {
  const config = paymentConfig();
  if (!paymentsEnabled() || !config || req.user.role === 'admin') {
    return res.status(503).json({ success: false, message: 'Question packages are temporarily unavailable.' });
  }
  const selected = questionPackages.find(item => item.questionCount === req.body?.questionCount);
  if (!selected) return res.status(400).json({ success: false, message: 'Choose one of the available question packages.' });
  const [existing] = await db.query(
    'SELECT id, razorpay_order_id, amount_paise, total_questions FROM exam_prep_purchases WHERE user_id = ? AND payment_mode = ? AND total_questions = ? AND paid_at IS NULL AND created_at >= CURRENT_TIMESTAMP - INTERVAL 1 DAY ORDER BY created_at DESC LIMIT 1',
    [req.user.id, config.mode, selected.questionCount]
  );
  if (existing) return res.json({ checkout: checkoutDetails(existing, config) });
  const checkout = await createExamPurchase(config, req.user.id, selected);
  res.status(201).json({ checkout });
}));

router.post('/:id/confirm', requireUser, paymentRoute(async (req, res) => {
  const config = paymentConfig();
  if (!config) return res.status(503).json({ success: false, message: 'Payment confirmation is temporarily unavailable.' });
  const [purchase] = await db.query(
    'SELECT * FROM exam_prep_purchases WHERE id = ? AND user_id = ? AND payment_mode = ?',
    [req.params.id, req.user.id, config.mode]
  );
  if (!purchase) return res.status(404).json({ success: false, message: 'Payment order not found.' });

  const { razorpay_payment_id: paymentId, razorpay_order_id: orderId, razorpay_signature: signature } = req.body || {};
  let payment;
  if (paymentId !== undefined || orderId !== undefined || signature !== undefined) {
    if (!validPaymentId(paymentId) || orderId !== purchase.razorpay_order_id ||
        !validSignature(purchase.razorpay_order_id + '|' + paymentId, signature, config.keySecret)) {
      return res.status(400).json({ success: false, message: 'Could not verify the payment details.' });
    }
    payment = await razorpayRequest(config, '/payments/' + paymentId);
  } else if (purchase.razorpay_payment_id) {
    payment = await razorpayRequest(config, '/payments/' + purchase.razorpay_payment_id);
  } else {
    const payments = await razorpayRequest(config, '/orders/' + purchase.razorpay_order_id + '/payments');
    payment = payments.items.find(item => capturedForPurchase(item, purchase));
  }
  const remainingQuestions = await fulfillExamPurchase(purchase, payment);
  res.json(remainingQuestions === null ? { status: 'pending' } : { status: 'paid', remainingQuestions });
}));

export const razorpayWebhook = paymentRoute(async (req, res) => {
  const config = paymentConfig();
  if (!config) return res.sendStatus(503);
  if (!Buffer.isBuffer(req.body) || !validSignature(req.body, req.get('X-Razorpay-Signature'), config.webhookSecret)) {
    return res.sendStatus(400);
  }
  let event;
  try {
    event = JSON.parse(req.body);
  } catch {
    return res.sendStatus(400);
  }
  if (event?.event !== 'payment.captured') return res.sendStatus(200);
  const entity = event.payload?.payment?.entity;
  if (!validPaymentId(entity?.id) || typeof entity.order_id !== 'string') return res.sendStatus(400);
  const [purchase] = await db.query(
    'SELECT * FROM exam_prep_purchases WHERE razorpay_order_id = ? AND payment_mode = ?', [entity.order_id, config.mode]
  );
  if (purchase && !purchase.razorpay_payment_id) {
    const payment = await razorpayRequest(config, '/payments/' + entity.id);
    await fulfillExamPurchase(purchase, payment);
  }
  res.sendStatus(200);
});

export default router;
