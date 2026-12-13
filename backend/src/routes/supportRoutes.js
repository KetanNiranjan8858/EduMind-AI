import express from 'express';
import { sendSupportEmail, supportEmailConfigured } from '../utils/mailer.js';

const router = express.Router();
const recentRequests = new Map();
const categories = new Set(['Enquiry', 'Problem', 'Suggestion']);
const emailPattern = /^[^\s@<>",;:()\\[\]]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

router.get('/', (_req, res) => res.json({ available: supportEmailConfigured() }));

router.post('/', express.json({ limit: '12kb' }), async (req, res) => {
  const { email, category, message } = req.body || {};
  if (typeof email !== 'string' || email.length > 254 || !emailPattern.test(email.trim()) ||
      !categories.has(category) || typeof message !== 'string' || message.trim().length < 10 ||
      message.length > 2000) {
    return res.status(400).json({ message: 'Enter a valid email and a message between 10 and 2,000 characters.' });
  }
  if (!supportEmailConfigured()) {
    return res.status(503).json({ message: 'Messaging is temporarily unavailable. Please try again later.' });
  }
  const now = Date.now();
  for (const [key, entry] of recentRequests) if (entry.until <= now) recentRequests.delete(key);
  const key = req.user?.id || req.ip;
  const entry = recentRequests.get(key) || { count: 0, until: now + 60_000 };
  if (entry.count >= 5) {
    return res.status(429).json({ message: 'Too many messages. Please try again in a minute.' });
  }
  entry.count += 1;
  recentRequests.set(key, entry);

  try {
    await sendSupportEmail({ email: email.trim(), category, message: message.trim() });
    return res.status(201).json({ success: true });
  } catch {
    return res.status(502).json({ message: 'Your message could not be sent. Please try again.' });
  }
});

export default router;
