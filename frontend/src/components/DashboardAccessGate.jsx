import React from 'react';
import { ArrowLeft, Brain, LockKeyhole } from 'lucide-react';

export default function DashboardAccessGate({ title, onHome, onSignIn }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-cream-100 px-4 py-8 text-slate-100">
      <section aria-labelledby="dashboard-access-heading" className="w-full max-w-md rounded-2xl border border-sand-300 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-5 flex items-center gap-2 text-sm font-bold text-teal-900">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-800 text-white"><Brain size={20} aria-hidden="true" /></span>
          EduMind AI
        </div>
        <h1 id="dashboard-access-heading" className="text-xl font-bold">Sign in to open {title}</h1>
        <p className="mt-2 text-sm text-slate-300">Use your account to see your selected exam, study progress, and saved work.</p>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button type="button" onClick={onSignIn} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-teal-800 px-4 text-sm font-semibold text-white hover:bg-teal-900">
            <LockKeyhole size={16} aria-hidden="true" /> Sign in
          </button>
          <button type="button" onClick={onHome} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-sand-300 px-4 text-sm font-semibold text-teal-900 hover:bg-cream-50">
            <ArrowLeft size={16} aria-hidden="true" /> Back to home
          </button>
        </div>
      </section>
    </main>
  );
}
