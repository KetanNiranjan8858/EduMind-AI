import React from 'react';
import { ShieldCheck } from 'lucide-react';

export default function AdminAccessGate({ currentUser, onSignIn, onReturnToPrep }) {
  return (
    <main className="min-h-screen grid place-items-center bg-cream-100 p-6">
      <section className="w-full max-w-md rounded-2xl border border-sand-300 bg-white p-8 shadow-sm">
        <ShieldCheck className="mb-4 h-8 w-8 text-teal-800" />
        <h1 className="text-xl font-bold">Administrator access</h1>
        <p className="mt-2 text-sm text-slate-400">
          {currentUser ? 'This account does not have administrator access.' : 'Sign in with an authorized administrator account.'}
        </p>
        {currentUser && (
          <p className="mt-3 text-sm text-slate-300">Ask the project owner to authorize the Account ID in your profile.</p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button onClick={onSignIn} className="rounded-lg bg-teal-800 px-4 py-2 text-sm font-semibold text-white">
            {currentUser ? 'Manage account' : 'Sign in'}
          </button>
          <button onClick={onReturnToPrep} className="rounded-lg border border-sand-300 px-4 py-2 text-sm">
            Return to Exam Prep
          </button>
        </div>
      </section>
    </main>
  );
}
