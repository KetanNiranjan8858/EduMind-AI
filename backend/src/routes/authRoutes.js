import express from 'express';
import {
  signup,
  login,
  adminLogin,
  googleLogin,
  googleConfig,
  getSession,
  updateOwnProfile,
  logout,
  forgotPassword,
  verifyOtp,
  resetPassword
} from '../controllers/authController.js';

import { getOwnStudentProfile } from '../controllers/studentProfileController.js';
import { requireUser } from '../utils/session.js';

const router = express.Router();
const recentRequests = new Map();

function limitAuthRequests(req, res, next) {
  const now = Date.now();
  for (const [key, entry] of recentRequests) if (entry.until <= now) recentRequests.delete(key);
  const entry = recentRequests.get(req.ip) || { count: 0, until: now + 60_000 };
  entry.count += 1;
  recentRequests.set(req.ip, entry);
  if (entry.count > 30) {
    return res.status(429).json({ success: false, message: 'Too many authentication requests. Try again in a minute.' });
  }
  next();
}

router.get('/session', requireUser, getSession);
router.get('/profile', requireUser, getOwnStudentProfile);
router.patch('/profile', requireUser, limitAuthRequests, updateOwnProfile);
router.get('/google/config', googleConfig);
router.post('/logout', logout);
router.use((req, res, next) => {
  if (req.method === 'POST' && !req.is('application/json')) {
    return res.status(415).json({ success: false, message: 'Send the request as JSON.' });
  }
  next();
});
router.use(limitAuthRequests);

router.post('/signup', signup);
router.post('/login', login);
router.post('/admin/login', adminLogin);
router.post('/google', googleLogin);
router.post('/forgot-password', forgotPassword);
router.post('/verify-otp', verifyOtp);
router.post('/reset-password', resetPassword);

export default router;
