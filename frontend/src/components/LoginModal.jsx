import ModalDialog from './ModalDialog';
import React, { useState, useEffect, useRef } from 'react';
import { normalizeAccountEmail } from '../../../backend/src/utils/accountEmail.js';
import { candidateExamTracks, examDashboardStatus } from '../data/examTracks';
import {
  X,
  User,
  Mail,
  Hash,
  Phone,
  Award,
  CheckCircle2,
  LogOut,
  ArrowRight,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
  Check,
  Sparkles,
  Loader2
} from 'lucide-react';
import {
  authSignup,
  authLogin,
  authGoogleLogin,
  authGoogleConfig,
  authForgotPassword,
  authResetPassword
} from '../utils/api';

let googleScript;

function loadGoogleIdentity() {
  if (window.google?.accounts?.id) return Promise.resolve();
  googleScript ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      googleScript = null;
      reject(new Error('Could not load Google Identity Services.'));
    };
    document.head.appendChild(script);
  });
  return googleScript;
}

export default function LoginModal(props) {
  return props.isOpen ? <LoginDialog {...props} /> : null;
}

function LoginDialog({
  isOpen,
  onClose,
  currentUser,
  onLogin,
  onLogout,
  loginPromptMessage = '',
  passwordResetOnly = false,
  initialTab = 'signin',
  initialExam = 'GATE CS / IT',
  initialEmail = ''
}) {
  // Tab state: 'signin' | 'signup'
  const [authTab, setAuthTab] = useState(initialTab);
  // Sub-view: whether forgot password flow is active
  const [showPasswordReset, setIsForgotPassword] = useState(false);
  const isForgotPassword = passwordResetOnly || showPasswordReset;

  // Common form inputs
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [targetExam, setTargetExam] = useState(initialExam);
  const signupExams = candidateExamTracks();
  const legacyExams = ['TCS NQT Prep', 'University Semester', 'Campus Placement'].filter(name => !signupExams.some(exam => exam.name === name));
  const selectedSignupExam = signupExams.some(exam => exam.name === targetExam) || legacyExams.includes(targetExam)
    ? targetExam : signupExams[0]?.name || legacyExams[0];

  // Password visibility
  const [showPassword, setShowPassword] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);

  // Validation & alerts
  const [emailError, setEmailError] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);

  // Forgot password wizard state
  const [forgotStep, setForgotStep] = useState(1); // 1: Enter email, 2: Enter OTP & new pass, 3: Success
  const [forgotEmail, setForgotEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const googleButton = useRef(null);
  const googleCallback = useRef(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Reset errors when switching tabs or views
  useEffect(() => {
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowNewPassword(false);
    setErrorMessage('');
    setSuccessMessage('');
    setEmailError('');
  }, [authTab, isForgotPassword]);

  // Resend OTP countdown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  googleCallback.current = handleGoogleAuth;

  useEffect(() => {
    if (!isOpen || isForgotPassword || currentUser) return;
    let active = true;
    setGoogleReady(false);
    authGoogleConfig().then(async clientId => {
      if (!clientId || !active) return;
      await loadGoogleIdentity();
      if (!active || !googleButton.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: response => {
          if (active) googleCallback.current(response.credential);
        }
      });
      googleButton.current.replaceChildren();
      window.google.accounts.id.renderButton(googleButton.current, {
        theme: 'outline',
        size: 'large',
        text: authTab === 'signup' ? 'signup_with' : 'continue_with'
      });
      setGoogleReady(true);
    }).catch(() => {
      if (active) setErrorMessage('Google sign-in could not load. You can sign in with a password.');
    });
    return () => { active = false; };
  }, [isOpen, isForgotPassword, currentUser, authTab]);

  if (!isOpen) return null;

  function validateEmail(val, allowLocalAdmin = false) {
    const trimmed = (val || '').trim();
    if (!trimmed) {
      setEmailError('Email address is required.');
      return false;
    }
    if (!normalizeAccountEmail(trimmed, { allowLocalAdmin })) {
      setEmailError('Enter a valid email address.');
      return false;
    }
    setEmailError('');
    return true;
  }

  function handleEmailChange(e) {
    const val = e.target.value;
    setEmail(val);
    if (val.trim()) validateEmail(val, authTab === 'signin');
    else setEmailError('');
  }

  // Handle Local Sign In
  async function handleSignInSubmit(e) {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!validateEmail(email, true)) return;
    if (!password) {
      setErrorMessage('Password is required.');
      return;
    }

    try {
      setLoading(true);
      const res = await authLogin({ email: email.trim(), password });
      if (res.user) {
        onLogin(res.user);
        onClose();
      }
    } catch (err) {
      setErrorMessage(err.message || 'Failed to sign in.');
    } finally {
      setLoading(false);
    }
  }

  // Handle Sign Up
  async function handleSignUpSubmit(e) {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!name.trim()) {
      setErrorMessage('Full name is required.');
      return;
    }
    if (!validateEmail(email)) return;
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    try {
      setLoading(true);
      const res = await authSignup({
        name: name.trim(),
        email: email.trim(),
        password,
        mobileNumber: mobileNumber.trim(),
        targetExam: selectedSignupExam
      });
      if (res.user) {
        onLogin(res.user);
        onClose();
      }
    } catch (err) {
      setErrorMessage(err.message || 'Sign up failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleAuth(credential) {
    setErrorMessage('');
    setLoading(true);
    try {
      const res = await authGoogleLogin({ credential, targetExam: selectedSignupExam });
      onLogin(res.user);
      onClose();
    } catch (err) {
      setErrorMessage(err.message || 'Google authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  // Forgot Password Step 1: Request OTP
  async function handleSendOtp(e) {
    if (e) e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const targetEmail = (forgotEmail || email).trim();
    if (!targetEmail || !validateEmail(targetEmail)) {
      setErrorMessage('Please enter your registered email address.');
      return;
    }

    try {
      setLoading(true);
      const res = await authForgotPassword({ email: targetEmail });
      setSuccessMessage(res.message);
      setForgotEmail(targetEmail);
      setForgotStep(2);
      setResendCooldown(60);
    } catch (err) {
      setErrorMessage(err.message || 'Could not send verification OTP.');
    } finally {
      setLoading(false);
    }
  }

  // Forgot Password Step 2: Verify OTP & Reset Password
  async function handleResetPasswordSubmit(e) {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!otp.trim()) {
      setErrorMessage('6-digit OTP code is required.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMessage('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    try {
      setLoading(true);
      const res = await authResetPassword({
        email: forgotEmail,
        otp: otp.trim(),
        newPassword
      });
      setSuccessMessage(res.message);
      setForgotStep(3);
    } catch (err) {
      setErrorMessage(err.message || 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  }

  // Reset back to signin view
  function handleBackToSignIn() {
    if (passwordResetOnly) {
      onClose();
      return;
    }
    setIsForgotPassword(false);
    setForgotStep(1);
    setAuthTab('signin');
    setOtp('');
    setNewPassword('');
    setConfirmNewPassword('');
    setErrorMessage('');
    setSuccessMessage('');
  }

  return (
    <ModalDialog label="Account access" className="max-w-md" onClose={loading ? undefined : onClose}>
      <div className="bg-dark-900 border border-slate-700/80 rounded-2xl w-full max-w-md max-h-[calc(100dvh-2rem)] shadow-2xl overflow-y-auto overscroll-contain flex flex-col">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-dark-850">
          <div className="flex items-center gap-3">
            <div className="p-2 duo-gradient text-white rounded-xl shadow-sm shadow-indigo-500/20">
              {currentUser ? (
                <ShieldCheck className="w-5 h-5 text-cyan-200" />
              ) : isForgotPassword ? (
                <KeyRound className="w-5 h-5 text-cyan-200" />
              ) : (
                <User className="w-5 h-5 text-cyan-200" />
              )}
            </div>
            <div>
              <h3 className="font-bold text-slate-100 text-sm">
                {currentUser
                  ? 'Candidate Profile'
                  : isForgotPassword
                  ? 'Forgot & Reset Password'
                  : authTab === 'signin'
                  ? 'Candidate Sign In'
                  : 'Create Candidate Account'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {currentUser
                  ? 'Manage your credentials and preparation track'
                  : isForgotPassword
                  ? 'Enter the six-digit code sent to your registered email'
                  : 'Grounded Computer-Based Testing & Study Workspace'}
              </p>
            </div>
          </div>
          <button
            aria-label="Close account access" disabled={loading}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ============================================================ */}
        {/* VIEW 1: CURRENT USER PROFILE (When Logged In) */}
        {/* ============================================================ */}
        {currentUser ? (
          <div className="p-6 space-y-4">
            <div className="p-4 rounded-xl bg-dark-950 border border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Candidate Name:</span>
                <strong className="text-slate-100 font-medium">{currentUser.name}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Account email:</span>
                <span className="text-slate-200 font-mono flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  {currentUser.email}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Roll / Candidate ID:</span>
                <span className="text-brand-300 font-mono font-bold">{currentUser.candidateId}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="shrink-0 text-slate-300">Account ID</span>
                <code className="ml-3 select-all break-all text-right font-mono text-teal-900">{currentUser.id}</code>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Target Track:</span>
                <span className="text-cyan-400 font-semibold">{currentUser.targetExam || 'GATE CS / IT'}</span>
              </div>
              {currentUser.role === 'admin' && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">System Role:</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold uppercase tracking-wider">
                    Administrator
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1 border-t border-slate-800/60">
                <span className="text-slate-400">Sign-In Method:</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-medium">
                  {currentUser.authProvider === 'google' ? 'Google Account' : 'Email & Password'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await onLogout();
                    onClose();
                  } catch (err) {
                    setErrorMessage(err.message);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded-xl flex items-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 text-xs font-semibold text-white duo-gradient duo-gradient-hover rounded-xl transition-all shadow-sm cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : isForgotPassword ? (
          /* ============================================================ */
          /* VIEW 2: FORGOT PASSWORD 3-STEP WIZARD */
          /* ============================================================ */
          <div className="p-6 space-y-4">
            {/* Global Error Banner */}
            {errorMessage && (
              <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Global Success Banner */}
            {successMessage && (
              <div role="status" className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* STEP 1: Enter Registered Email */}
            {forgotStep === 1 && (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Enter your registered email address to receive a <strong>six-digit reset code</strong>.
                </p>

                <div>
                  <label htmlFor="reset-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Registered email address <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      id="reset-email" autoComplete="email"
                      type="email"
                      value={forgotEmail || email}
                      onChange={(e) => {
                        setForgotEmail(e.target.value);
                        setEmail(e.target.value);
                      }}
                      placeholder="you@example.com"
                      required
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-dark-950 border border-slate-800 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-brand-500 text-xs transition-colors"
                      data-initial-focus autoFocus
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={handleBackToSignIn}
                    className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Sign In</span>
                  </button>

                  <button
                    type="submit"
                    disabled={loading || !(forgotEmail || email).trim()}
                    className="px-5 py-2.5 bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-2 shadow-md shadow-brand-500/20 transition-all cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                    <span>Send 6-Digit OTP</span>
                  </button>
                </div>
              </form>
            )}

            {/* STEP 2: Enter 6-digit OTP & New Password */}
            {forgotStep === 2 && (
              <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
                <div className="p-3 bg-dark-950 border border-slate-800 rounded-xl space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-300">
                    <span>Check your inbox:</span>
                    <strong className="text-slate-100 font-mono">{forgotEmail}</strong>
                  </div>
                </div>

                {/* OTP Input */}
                <div>
                  <div className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center justify-between">
                    <label htmlFor="otp">6-Digit Verification OTP <span className="text-rose-400">*</span></label>
                    {resendCooldown > 0 ? (
                      <span className="text-[11px] text-slate-500 font-mono">Resend in {resendCooldown}s</span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSendOtp} disabled={loading}
                        className="text-[11px] text-brand-400 hover:underline"
                      >
                        Resend OTP
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      id="otp" autoComplete="one-time-code" inputMode="numeric"
                      type="text"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="e.g. 749201"
                      required
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-dark-950 border border-slate-800 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-brand-500 text-sm font-mono tracking-widest transition-colors"
                      data-initial-focus autoFocus
                    />
                  </div>
                </div>

                {/* New Password */}
                <div>
                  <label htmlFor="new-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    New Password (min 6 chars) <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      id="new-password" autoComplete="new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      minLength={6}
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-dark-950 border border-slate-800 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-brand-500 text-xs transition-colors"
                    />
                    <button
                      type="button"
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3.5 top-2.5 text-slate-500 hover:text-slate-300 transition-colors"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Confirm New Password */}
                <div>
                  <label htmlFor="confirm-new-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Confirm New Password <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      id="confirm-new-password" autoComplete="new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      minLength={6}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-dark-950 border border-slate-800 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-brand-500 text-xs transition-colors"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setForgotStep(1)}
                    className="text-xs text-slate-400 hover:text-slate-200 flex items-center gap-1 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Change Email</span>
                  </button>

                  <button
                    type="submit"
                    disabled={loading || otp.length < 6 || !newPassword}
                    className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-2 shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Reset Password</span>
                  </button>
                </div>
              </form>
            )}

            {/* STEP 3: Password Reset Success */}
            {forgotStep === 3 && (
              <div className="text-center py-4 space-y-4">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-bold text-white text-sm">Password Reset Complete!</h4>
                  <p className="text-xs text-slate-400 mt-1">
                    Your password has been successfully updated. You can now sign in with your new credentials.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBackToSignIn}
                  className="w-full py-2.5 bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold rounded-xl transition-all shadow-md shadow-brand-500/20"
                >
                  Sign In with New Password
                </button>
              </div>
            )}
          </div>
        ) : (
          /* ============================================================ */
          /* VIEW 3: SIGN IN / SIGN UP TABS */
          /* ============================================================ */
          <div className="flex flex-col">
            {/* Tab Switcher */}
            <div className="grid grid-cols-2 p-1.5 bg-dark-950/70 border-b border-slate-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAuthTab('signin')}
                disabled={loading} aria-pressed={authTab === 'signin'}
                className={`py-2 text-center rounded-xl transition-all cursor-pointer ${
                  authTab === 'signin'
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setAuthTab('signup')}
                disabled={loading} aria-pressed={authTab === 'signup'}
                className={`py-2 text-center rounded-xl transition-all cursor-pointer ${
                  authTab === 'signup'
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sign Up (Create Account)
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Reason For Login Banner */}
              {loginPromptMessage && !errorMessage && !successMessage && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2 animate-in fade-in">
                  <Lock className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{loginPromptMessage}</span>
                </div>
              )}

              {/* Error Banner */}
              {errorMessage && (
                <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Success Banner */}
              {successMessage && (
                <div role="status" className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMessage}</span>
                </div>
              )}

              {/* TAB A: SIGN IN FORM */}
              {authTab === 'signin' && (
                <form onSubmit={handleSignInSubmit} className="space-y-4">
                  {/* Email Field */}
                  <div>
                    <label htmlFor="signin-email" className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center justify-between">
                      <span>Email address <span className="text-rose-400">*</span></span>
                    </label>
                    <div className="relative">
                      <Mail className={`w-4 h-4 absolute left-3.5 top-3 transition-colors ${emailError ? 'text-rose-400' : 'text-slate-500'}`} />
                      <input
                        id="signin-email" autoComplete="username"
                        type="email"
                        value={email}
                        onChange={handleEmailChange}
                        placeholder="Enter your email address"
                        required
                        className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-dark-950 border text-slate-100 placeholder:text-slate-600 focus:outline-none text-xs transition-colors ${
                          emailError ? 'border-rose-500 focus:border-rose-400' : 'border-slate-800 focus:border-brand-500'
                        }`}
                        data-initial-focus autoFocus
                      />
                    </div>
                    {emailError && (
                      <p className="mt-1 text-[11px] text-rose-400 flex items-center gap-1">
                        <span>⚠️</span>
                        <span>{emailError}</span>
                      </p>
                    )}
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="signin-password" className="text-xs font-medium text-slate-300">
                        Password <span className="text-rose-400">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsForgotPassword(true);
                          setForgotEmail(email);
                        }}
                        className="text-[11px] text-brand-400 hover:text-brand-300 hover:underline transition-colors cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        id="signin-password" autoComplete="current-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-dark-950 border border-slate-800 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-brand-500 text-xs transition-colors"
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 top-2.5 text-slate-500 hover:text-slate-300 transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={loading || !email.trim() || !password || Boolean(emailError)}
                    className="w-full py-2.5 duo-gradient duo-gradient-hover disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-indigo-500/20 transition-all cursor-pointer disabled:cursor-not-allowed"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                    <span>Sign In as Candidate</span>
                  </button>

                  {/* Divider */}
                  {googleReady && <div className="relative my-3 flex items-center justify-center">
                    <div className="border-t border-slate-800 w-full" />
                    <span className="bg-dark-900 px-3 text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                      OR
                    </span>
                  </div>}

                  <div ref={googleButton} className="flex justify-center" />
                </form>
              )}

              {/* TAB B: SIGN UP (CREATE ACCOUNT) FORM */}
              {authTab === 'signup' && (
                <form onSubmit={handleSignUpSubmit} className="space-y-3.5">
                  {/* Full Name */}
                  <div>
                    <label htmlFor="signup-name" className="block text-xs font-medium text-slate-300 mb-1">
                      Full Name <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        id="signup-name" autoComplete="name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Ketan Verma"
                        required
                        className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-dark-950 border border-slate-800 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-brand-500 text-xs transition-colors"
                        data-initial-focus autoFocus
                      />
                    </div>
                  </div>

                  {/* Email Address */}
                  <div>
                    <label htmlFor="signup-email" className="block text-xs font-medium text-slate-300 mb-1 flex items-center justify-between">
                      <span>Email address <span className="text-rose-400">*</span></span>
                    </label>
                    <div className="relative">
                      <Mail className={`w-4 h-4 absolute left-3.5 top-3 transition-colors ${emailError ? 'text-rose-400' : 'text-slate-500'}`} />
                      <input
                        id="signup-email" autoComplete="email"
                        type="email"
                        value={email}
                        onChange={handleEmailChange}
                        placeholder="you@example.com"
                        required
                        className={`w-full pl-10 pr-3.5 py-2 rounded-xl bg-dark-950 border text-slate-100 placeholder:text-slate-600 focus:outline-none text-xs transition-colors ${
                          emailError ? 'border-rose-500 focus:border-rose-400' : 'border-slate-800 focus:border-brand-500'
                        }`}
                      />
                    </div>
                    {emailError && (
                      <p className="mt-1 text-[11px] text-rose-400 flex items-center gap-1">
                        <span>⚠️</span>
                        <span>{emailError}</span>
                      </p>
                    )}
                  </div>

                  {/* Password & Confirm Password side by side */}
                  <div className="grid gap-2.5 min-[420px]:grid-cols-2">
                    <div>
                      <label htmlFor="signup-password" className="block text-xs font-medium text-slate-300 mb-1">
                        Password <span className="text-rose-400">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
                        <input
                          id="signup-password" autoComplete="new-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="min 6 chars"
                          required
                          minLength={6}
                          className="w-full pl-8 pr-7 py-2 rounded-xl bg-dark-950 border border-slate-800 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-brand-500 text-xs transition-colors"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-2 top-2.5 text-slate-500 hover:text-slate-300"
                        >
                          {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="confirm-password" className="block text-xs font-medium text-slate-300 mb-1">
                        Confirm <span className="text-rose-400">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
                        <input
                          id="confirm-password" autoComplete="new-password"
                          type={showPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="repeat"
                          required
                          minLength={6}
                          className={`w-full pl-8 pr-7 py-2 rounded-xl bg-dark-950 border text-slate-100 placeholder:text-slate-600 focus:outline-none text-xs transition-colors ${
                            confirmPassword && confirmPassword !== password
                              ? 'border-rose-500'
                              : 'border-slate-800 focus:border-brand-500'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-2.5 min-[420px]:grid-cols-2">
                    <div>
                      <label htmlFor="signup-phone" className="block text-xs font-medium text-slate-300 mb-1">
                        Mobile number (10 digits)
                      </label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" aria-hidden="true" />
                        <input
                          id="signup-phone"
                          type="tel"
                          maxLength={10}
                          autoComplete="tel-national"
                          inputMode="numeric"
                          pattern="[0-9]{10}"
                          required
                          value={mobileNumber}
                          onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, ''))}
                          placeholder="Mobile number"
                          className="w-full pl-8 pr-3 py-2 rounded-xl bg-dark-950 border border-slate-800 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-brand-500 text-xs font-mono transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="signup-exam" className="block text-xs font-medium text-slate-300 mb-1">
                        Target Exam
                      </label>
                      <div className="relative">
                        <Award className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
                        <select
                          id="signup-exam"
                          value={selectedSignupExam}
                          onChange={(e) => setTargetExam(e.target.value)}
                          className="w-full pl-8 pr-2 py-2 rounded-xl bg-dark-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-brand-500 text-xs transition-colors"
                        >
                          {signupExams.map(exam => <option key={exam.id} value={exam.name}>{exam.name}{examDashboardStatus(exam.id) === 'coming-soon' ? ' (coming soon)' : ''}</option>)}
                          {legacyExams.map(name => <option key={name} value={name}>{name === 'TCS NQT Prep' ? 'TCS NQT' : name === 'Campus Placement' ? 'Placements' : 'Semester Finals'}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Sign Up Submit */}
                  <button
                    type="submit"
                    disabled={
                      loading ||
                      !name.trim() ||
                      !email.trim() ||
                      password.length < 6 ||
                      password !== confirmPassword ||
                      Boolean(emailError)
                    }
                    className="w-full py-2.5 duo-gradient duo-gradient-hover disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-indigo-500/20 transition-all cursor-pointer disabled:cursor-not-allowed"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>Create Account & Sign In</span>
                  </button>

                  {/* Divider */}
                  {googleReady && <div className="relative my-2 flex items-center justify-center">
                    <div className="border-t border-slate-800 w-full" />
                    <span className="bg-dark-900 px-3 text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                      OR
                    </span>
                  </div>}

                  <div ref={googleButton} className="flex justify-center" />
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
