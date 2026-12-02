import { randomBytes } from 'node:crypto';
import db from '../config/db.js';
import { verifyPassword } from './security.js';

const cookieName = 'edumind_session';
const maxAge = 12 * 60 * 60 * 1000;
const sessions = new Map();
const adminPasswordFailures = new Map();
const appOrigins = new Set((process.env.APP_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean));

function cookieOptions() {
  return { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/' };
}

function sessionToken(req) {
  const cookie = req.headers.cookie?.split(';').find(part => part.trim().startsWith(cookieName + '='));
  return cookie?.trim().slice(cookieName.length + 1);
}

export function readSession(req, res, next) {
  const token = sessionToken(req);
  const session = sessions.get(token);
  if (session?.expiresAt > Date.now()) req.userId = session.userId;
  else sessions.delete(token);
  next();
}

export function startSession(req, res, userId) {
  const token = randomBytes(32).toString('hex');
  sessions.delete(sessionToken(req));
  for (const [key, session] of sessions) {
    if (session.expiresAt <= Date.now()) sessions.delete(key);
  }
  sessions.set(token, { userId, expiresAt: Date.now() + maxAge });
  res.cookie(cookieName, token, { ...cookieOptions(), maxAge });
}

export function endSession(req, res) {
  sessions.delete(sessionToken(req));
  res.clearCookie(cookieName, cookieOptions());
}

export function revokeUserSessions(userId) {
  for (const [token, session] of sessions) {
    if (session.userId === userId) sessions.delete(token);
  }
}

export function userProfile(user) {
  const adminIds = (process.env.ADMIN_USER_IDS || '').split(',').map(id => id.trim());
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    candidateId: user.candidate_id,
    targetExam: user.target_exam,
    createdAt: user.created_at,
    authProvider: user.auth_provider?.startsWith('google') ? 'google' : 'local',
    role: adminIds.includes(user.id) ? 'admin' : 'student'
  };
}

export async function requireUser(req, res, next) {
  if (!req.userId) return res.status(401).json({ success: false, message: 'Please sign in to continue.' });

  try {
    const [user] = await db.query('SELECT * FROM users WHERE id = ?', [req.userId]);
    if (!user) {
      endSession(req, res);
      return res.status(401).json({ success: false, message: 'Please sign in again.' });
    }
    req.user = userProfile(user);
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Administrator access is required.' });
  }
  next();
}

export async function confirmAdminPassword(req, res) {
  const [user] = await db.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!user?.password_hash || user.auth_provider?.startsWith('google')) {
    res.status(403).json({ success: false, message: 'Sign in with a password-based administrator account to make this change.' });
    return false;
  }

  const now = Date.now();
  for (const [id, entry] of adminPasswordFailures) {
    if (entry.expiresAt <= now) adminPasswordFailures.delete(id);
  }
  const failures = adminPasswordFailures.get(user.id) || { count: 0, expiresAt: now + 60_000 };
  if (failures.count >= 5) {
    res.status(429).json({ success: false, message: 'Too many incorrect passwords. Try again in a minute.' });
    return false;
  }

  let password = '';
  try {
    password = decodeURIComponent(req.get('X-Admin-Password') || '');
  } catch {
    // A malformed header cannot confirm an action.
  }
  if (!password || password.length > 256 || !verifyPassword(password, user.password_hash)) {
    if (password) {
      failures.count += 1;
      adminPasswordFailures.set(user.id, failures);
    }
    res.status(403).json({ success: false, code: 'ADMIN_PASSWORD_REQUIRED', message: password ? 'Incorrect administrator password.' : 'Enter your administrator password to make this change.' });
    return false;
  }
  adminPasswordFailures.delete(user.id);
  return true;
}

export async function requireAdminPassword(req, res, next) {
  try {
    if (await confirmAdminPassword(req, res)) next();
  } catch (err) {
    next(err);
  }
}

export function sameOriginWrites(req, res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const fetchSite = req.get('Sec-Fetch-Site');
    const origin = req.get('Origin');
    const host = req.get('Host');
    if ((fetchSite && fetchSite !== 'same-origin') ||
        (origin && origin !== 'http://' + host && origin !== 'https://' + host && !appOrigins.has(origin))) {
      return res.status(403).json({ success: false, message: 'Cross-origin requests are not allowed.' });
    }
  }
  next();
}
