import React from 'react';
import mark from './edumind-mark.svg';
import { ArrowLeft, LockKeyhole } from 'lucide-react';

export default function DashboardAccessGate({ title, onHome, onSignIn }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-8 text-ink">
      <section aria-labelledby="dashboard-access-heading" className="w-full max-w-md ui-panel p-6 sm:p-8">
        <div className="mb-5 flex items-center gap-2 text-lg font-display font-bold text-ink">
          <img src={mark} width="36" height="33" alt="" />
          EduMind AI
        </div>
        <h1 id="dashboard-access-heading" className="text-2xl font-bold">Sign in to open {title}</h1>
        <p className="mt-2 text-sm text-body">Use your account to see your selected exam, study progress, and saved work.</p>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button type="button" onClick={onSignIn} className="ui-primary">
            <LockKeyhole size={16} aria-hidden="true" /> Sign in
          </button>
          <button type="button" onClick={onHome} className="ui-secondary">
            <ArrowLeft size={16} aria-hidden="true" /> Back to home
          </button>
        </div>
      </section>
    </main>
  );
}
