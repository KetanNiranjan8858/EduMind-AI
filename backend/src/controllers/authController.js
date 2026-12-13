import { createHash } from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { OAuth2Client } from 'google-auth-library';
import db from '../config/db.js';
import { generateOTP, hashPassword, isValidGmail, verifyPassword } from '../utils/security.js';
import { emailConfigured, sendOtpEmail } from '../utils/mailer.js';
import { endSession, revokeUserSessions, startSession, userProfile } from '../utils/session.js';
import { isLocalAdminEmail, normalizeAccountEmail as normalizeEmail } from '../utils/accountEmail.js';

const google = new OAuth2Client();
const resets = new Map();
const resetRequests = new Map();
const resetLifetime = 10 * 60 * 1000;

const validPassword = value => typeof value === 'string' && value.length >= 6 && value.length <= 256;
const normalizeMobile = value => {
  if (typeof value !== 'string' || value.length > 32) return null;
  const number = value.trim().replace(/[\s()-]/g, '');
  return /^\+?[1-9]\d{9,14}$/.test(number) ? number : null;
};

async function replyWithSession(req, res, user, status = 200) {
  await startSession(req, res, user.id);
  return res.status(status).json({ success: true, user: userProfile(user) });
}

async function findUser(email) {
  const [user] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
  return user;
}

async function createAccount({ email, name, passwordHash, authProvider, candidateId, targetExam, mobileNumber = null }) {
  const id = 'usr_' + uuidv4();
  const user = {
    id,
    name: name.trim().slice(0, 150),
    email,
    password_hash: passwordHash,
    candidate_id: (typeof candidateId === 'string' && candidateId.trim().slice(0, 48)) || 'EDM-' + uuidv4().slice(0, 12).toUpperCase(),
    mobile_number: mobileNumber,
    target_exam: (typeof targetExam === 'string' && targetExam.trim().slice(0, 50)) || 'GATE CS / IT',
    auth_provider: authProvider
  };
  await db.query(
    'INSERT INTO users (id, name, email, password_hash, candidate_id, target_exam, auth_provider, mobile_number) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, user.name, email, passwordHash, user.candidate_id, user.target_exam, authProvider, mobileNumber]
  );
  return user;
}

export async function signup(req, res, next) {
  try {
    const { name, email, password, candidateId, targetExam, mobileNumber } = req.body;
    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail || typeof name !== 'string' || !name.trim() || !validPassword(password)) {
      return res.status(400).json({ success: false, message: 'Enter a name, valid email address, and a password of 6–256 characters.' });
    }
    if (await findUser(cleanEmail)) {
      return res.status(409).json({ success: false, message: 'An account already exists for this email.' });
    }
    const normalizedMobile = mobileNumber === undefined ? null : normalizeMobile(mobileNumber);
    if (mobileNumber !== undefined && !normalizedMobile) {
      return res.status(400).json({ message: 'Enter a valid mobile number with 10–15 digits.' });
    }
    const user = await createAccount({ email: cleanEmail, name, passwordHash: hashPassword(password), authProvider: 'local', candidateId, targetExam, mobileNumber: normalizedMobile });
    return await replyWithSession(req, res, user, 201);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'An account already exists for this email.' });
    next(err);
  }
}

async function passwordLogin(req, res, next, adminOnly) {
  try {
    const { email, password } = req.body;
    const address = normalizeEmail(email, { allowLocalAdmin: true });
    const user = address && validPassword(password) ? await findUser(address) : null;
    if (!user || (isLocalAdminEmail(address) && userProfile(user).role !== 'admin') ||
        user.auth_provider?.startsWith('google') || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }
    if (adminOnly && userProfile(user).role !== 'admin') {
      return res.status(403).json({ success: false, message: 'This account does not have administrator access.' });
    }
    return await replyWithSession(req, res, user);
  } catch (err) {
    next(err);
  }
}

export const login = (req, res, next) => passwordLogin(req, res, next, false);
export const adminLogin = (req, res, next) => passwordLogin(req, res, next, true);

export function googleConfig(req, res) {
  res.json({ clientId: process.env.GOOGLE_CLIENT_ID || null });
}

export async function googleLogin(req, res, next) {
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!audience) return res.status(503).json({ success: false, message: 'Google sign-in is unavailable.' });

  const { credential, candidateId, targetExam } = req.body;
  if (typeof credential !== 'string' || credential.length > 8192) {
    return res.status(400).json({ success: false, message: 'A Google ID token is required.' });
  }

  let claims;
  try {
    claims = (await google.verifyIdToken({ idToken: credential, audience })).getPayload();
  } catch {
    return res.status(401).json({ success: false, message: 'Google could not verify this sign-in.' });
  }
  const email = isValidGmail(claims?.email) ? normalizeEmail(claims.email) : null;
  if (!email || claims.email_verified !== true || typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 255) {
    return res.status(401).json({ success: false, message: 'A verified Google account is required.' });
  }

  try {
    const authProvider = 'google:' + createHash('sha256').update(claims.sub).digest('base64url');
    let user = await findUser(email);
    if (user?.auth_provider === 'google') {
      await db.query('UPDATE users SET auth_provider = ?, password_hash = NULL WHERE id = ? AND auth_provider = ?', [authProvider, user.id, 'google']);
      user = await findUser(email);
    }
    if (user && user.auth_provider !== authProvider) {
      return res.status(409).json({ success: false, message: 'This email is already associated with another sign-in method.' });
    }
    user ||= await createAccount({ email, name: claims.name?.trim() || email.split('@')[0], passwordHash: null, authProvider, candidateId, targetExam });
    return await replyWithSession(req, res, user);
  } catch (err) {
    next(err);
  }
}

export async function updateOwnProfile(req, res, next) {
  const allowed = ['name', 'candidateId', 'targetExam', 'email', 'currentPassword', 'mobileNumber'];
  if (!req.body || Object.keys(req.body).some(key => !allowed.includes(key))) {
    return res.status(400).json({ success: false, message: 'Only profile fields can be changed here.' });
  }

  try {
    const [user] = await db.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (!user) return res.status(401).json({ success: false, message: 'Please sign in again.' });
    const values = [
      ['name', user.name, 150], ['candidateId', user.candidate_id || '', 50], ['targetExam', user.target_exam || '', 100]
    ].map(([key, current, max]) => {
      const value = req.body[key] ?? current;
      return typeof value === 'string' && value.trim().length <= max ? value.trim() : null;
    });
    const [name, candidateId, targetExam] = values;
    if (!name || candidateId === null || targetExam === null) {
      return res.status(400).json({ success: false, message: 'Enter a valid name, candidate ID, and target exam.' });
    }
    const mobileNumber = req.body.mobileNumber === undefined ? null : normalizeMobile(req.body.mobileNumber);
    if (req.body.mobileNumber !== undefined && !mobileNumber) {
      return res.status(400).json({ message: 'Enter a valid mobile number with 10–15 digits.' });
    }

    const requestedEmail = req.body.email;
    let email = user.email;
    if (requestedEmail !== undefined && requestedEmail !== email) {
      const address = normalizeEmail(requestedEmail);
      if (!address || userProfile(user).authProvider !== 'local' || userProfile(user).role === 'admin') {
        return res.status(400).json({ success: false, message: 'Only student password accounts can change to another email address.' });
      }
      if (!validPassword(req.body.currentPassword) || !verifyPassword(req.body.currentPassword, user.password_hash)) {
        return res.status(403).json({ success: false, message: 'Enter your current password to change your email.' });
      }
      email = address;
    }

    await db.query('UPDATE users SET name = ?, candidate_id = ?, target_exam = ?, email = ?, mobile_number = COALESCE(?, mobile_number) WHERE id = ?', [
      name, candidateId, targetExam, email, mobileNumber, user.id
    ]);
    const updated = { ...user, name, candidate_id: candidateId, target_exam: targetExam, email, mobile_number: mobileNumber ?? user.mobile_number };
    if (email !== user.email) {
      revokePasswordReset(user.email);
      await revokeUserSessions(user.id);
      return await replyWithSession(req, res, updated);
    }
    return res.json({ success: true, user: userProfile(updated) });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'That email is already in use.' });
    next(err);
  }
}

export function getSession(req, res) {
  res.set('Cache-Control', 'no-store').json({ success: true, user: req.user });
}

export async function logout(req, res, next) {
  try {
    await endSession(req, res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req, res, next) {
  const email = normalizeEmail(req.body.email);
  if (!email) return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
  if (!emailConfigured()) return res.status(503).json({ success: false, message: 'Password reset email is unavailable.' });

  const now = Date.now();
  for (const [key, reset] of resets) if (reset.expiresAt <= now) resets.delete(key);
  for (const [key, expiresAt] of resetRequests) if (expiresAt <= now) resetRequests.delete(key);
  if (resetRequests.has(email)) {
    return res.status(429).json({ success: false, message: 'Wait a minute before requesting another code.' });
  }
  resetRequests.set(email, now + 60_000);
  const reply = { success: true, message: 'If this address has a password account, a verification code will be sent.', expiresInMinutes: 10 };

  try {
    const user = await findUser(email);
    if (user?.password_hash && !user.auth_provider?.startsWith('google')) {
      const otp = generateOTP();
      const reset = { id: user.id, otp, expiresAt: now + resetLifetime, remaining: 5 };
      resets.set(email, reset);
      try {
        await sendOtpEmail({ toEmail: email, otp });
        console.info('[EduMind Mailer] Password reset email accepted by the mail provider.');
      } catch {
        if (resets.get(email) === reset) resets.delete(email);
        console.error('[EduMind Mailer] Password reset email delivery failed.');
      }
    } else {
      console.info('[EduMind Mailer] Password reset skipped for an address without a password account.');
    }
    return res.json(reply);
  } catch (err) {
    next(err);
  }
}

export function revokePasswordReset(email) {
  resets.delete(email);
}

function checkReset(email, otp) {
  const reset = resets.get(email);
  if (!reset || reset.expiresAt <= Date.now()) {
    resets.delete(email);
    return null;
  }
  if (reset.otp === otp) return reset;
  reset.remaining -= 1;
  if (reset.remaining <= 0) resets.delete(email);
  return null;
}

export function verifyOtp(req, res) {
  if (!checkReset(normalizeEmail(req.body.email), req.body.otp)) {
    return res.status(400).json({ success: false, message: 'The verification code is invalid or expired.' });
  }
  res.json({ success: true, message: 'Verification code accepted.' });
}

export async function resetPassword(req, res, next) {
  const email = normalizeEmail(req.body.email);
  const { otp, newPassword } = req.body;
  if (!validPassword(newPassword)) return res.status(400).json({ success: false, message: 'Enter a password of 6–256 characters.' });
  const reset = checkReset(email, otp);
  if (!reset) return res.status(400).json({ success: false, message: 'The verification code is invalid or expired.' });
  resets.delete(email);

  try {
    const result = await db.query('UPDATE users SET password_hash = ?, otp_code = NULL, otp_expires_at = NULL WHERE id = ?', [hashPassword(newPassword), reset.id]);
    if (!result?.affectedRows) return res.status(400).json({ success: false, message: 'Request a new verification code.' });
    await revokeUserSessions(reset.id);
    return res.json({ success: true, message: 'Password reset successfully. You can now sign in.' });
  } catch (err) {
    next(err);
  }
}
