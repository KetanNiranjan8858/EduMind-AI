import React, { useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { authLogin } from '../../utils/api';
import LoginModal from '../LoginModal';

const inputClass = 'mt-1.5 min-h-11 w-full rounded-lg border border-sand-300 bg-white px-3 text-sm text-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700';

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
    <main className="grid min-h-dvh place-items-center bg-cream-100 p-4 sm:p-6">
      <section aria-labelledby="admin-sign-in-title" className="w-full max-w-md rounded-2xl border border-sand-300 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl bg-teal-800 text-white">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 id="admin-sign-in-title" className="text-2xl font-bold tracking-tight text-teal-900">Admin sign-in</h1>
        <p className="mt-2 text-sm text-teal-800">Sign in to manage the Exam Prep dashboard.</p>
        {currentUser && (
          <div className="mt-5 rounded-lg border border-sand-300 bg-cream-50 p-3 text-sm text-teal-900">
            <p className="break-words">{currentUser.email} has student access. Sign in with an administrator account.</p>
            <p className="mt-2">Current Account ID <code className="select-all break-all">{currentUser.id}</code></p>
          </div>
        )}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4" aria-busy={loading}>
          <label className="block text-sm font-semibold text-teal-900">
            Email address
            <input className={inputClass} name="email" type="email" autoComplete="username" required
              value={email} onChange={event => setEmail(event.target.value)} />
          </label>
          <label className="block text-sm font-semibold text-teal-900">
            Password
            <input className={inputClass} name="password" type="password" autoComplete="current-password" required
              value={password} onChange={event => setPassword(event.target.value)} />
          </label>
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          <button type="submit" disabled={loading}
            className="min-h-11 w-full rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-60">
            {loading ? 'Signing in…' : 'Sign in as admin'}
          </button>
        </form>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-teal-800">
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
