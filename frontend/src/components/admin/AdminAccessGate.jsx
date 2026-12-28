import React, { useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { authLogin } from '../../utils/api';
import LoginModal from '../LoginModal';

const inputClass = 'ui-field mt-1.5 min-h-11 w-full rounded-lg border border-line bg-paper px-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';

export default function AdminAccessGate({ currentUser, onLogin, onReturnToPrep }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user } = await authLogin({ email: email.trim(), password }, { admin: true });
      onLogin(user);
    } catch (err) {
      setError(err.message || 'Could not sign in to the admin dashboard.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas p-4 sm:p-6">
      <section aria-labelledby="admin-sign-in-title" className="w-full max-w-md ui-panel p-6 sm:p-8">
        <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl bg-button text-white">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 id="admin-sign-in-title" className="text-2xl font-bold tracking-tight text-ink">Admin sign-in</h1>
        <p className="mt-2 text-sm text-brand">Sign in to manage the Exam Prep dashboard.</p>
        {currentUser && (
          <div className="mt-5 rounded-lg border border-line bg-canvas p-3 text-sm text-ink">
            <p className="break-words">{currentUser.email} has student access. Sign in with an administrator account.</p>
            <p className="mt-2">Current Account ID <code className="select-all break-all">{currentUser.id}</code></p>
          </div>
        )}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4" aria-busy={loading}>
          <label className="block text-sm font-semibold text-ink">
            Email address
            <input className={inputClass} name="email" type="email" autoComplete="username" required
              value={email} onChange={event => setEmail(event.target.value)} />
          </label>
          <label className="block text-sm font-semibold text-ink">
            Password
            <input className={inputClass} name="password" type="password" autoComplete="current-password" required
              value={password} onChange={event => setPassword(event.target.value)} />
          </label>
          {error && <p role="alert" className="rounded-lg border border-error-edge bg-error-wash px-3 py-2 text-sm text-error">{error}</p>}
          <button type="submit" disabled={loading}
            className="min-h-11 w-full rounded-lg bg-button px-4 text-sm font-semibold text-white hover:bg-hover disabled:opacity-60">
            {loading ? 'Signing in…' : 'Sign in as admin'}
          </button>
        </form>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-brand">
          <button type="button" onClick={onReturnToPrep} className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Exam Prep
          </button>
          <button type="button" onClick={() => setResetOpen(true)} className="underline-offset-4 hover:underline">Forgot password?</button>
        </div>
      </section>
      {resetOpen && <LoginModal isOpen passwordResetOnly initialEmail={email} onClose={() => setResetOpen(false)} />}
    </main>
  );
}
