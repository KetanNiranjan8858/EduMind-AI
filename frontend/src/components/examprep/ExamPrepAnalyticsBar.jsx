import React from 'react';
import { BarChart3 } from 'lucide-react';

export default function ExamPrepAnalyticsBar({
  currentUser,
  attemptedSubjectCount,
  mockTestsCount,
  totalAttempted,
  accuracy,
  totalCorrect,
  totalIncorrect,
  overallPercentage,
  avgTimePerQuestion,
  totalTimeTakenSeconds,
  onOpenSubjectAnalytics
}) {
  const metrics = [
    { label: 'Questions answered', value: totalAttempted, detail: attemptedSubjectCount + ' subjects practiced' },
    { label: 'Accuracy', value: totalAttempted ? accuracy + '%' : '—', detail: totalCorrect + ' correct · ' + totalIncorrect + ' incorrect' },
    { label: 'Overall score', value: overallPercentage + '%' },
    { label: 'Average time per answer', value: totalAttempted ? avgTimePerQuestion + 's' : '—' },
    { label: 'Time spent', value: totalTimeTakenSeconds < 60 ? totalTimeTakenSeconds + 's' : Math.round(totalTimeTakenSeconds / 60) + ' min', detail: mockTestsCount + (mockTestsCount === 1 ? ' test completed' : ' tests completed') }
  ];

  return (
    <section aria-labelledby="prep-progress-heading" className="rounded-2xl border border-sand-300 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="prep-progress-heading" className="flex items-center gap-2 text-sm font-bold text-slate-100">
          <BarChart3 className="h-4 w-4 text-teal-800" /> Practice progress
        </h2>
        {mockTestsCount > 0 && (
          <button
            type="button"
            onClick={onOpenSubjectAnalytics}
            className="rounded-lg border border-sand-300 bg-cream-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-cream-200"
          >
            Subject breakdown
          </button>
        )}
      </div>
      {mockTestsCount > 0 ? (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 min-[1100px]:grid-cols-5">
          {metrics.map(({ label, value, detail }) => (
            <div key={label} className="rounded-xl border border-sand-300 bg-cream-50 p-3">
              <dt className="text-xs font-medium text-slate-300">{label}</dt>
              <dd className="mt-1 text-lg font-bold tabular-nums text-teal-800">{value}</dd>
              {detail && <dd className="mt-1 text-xs text-slate-300">{detail}</dd>}
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-slate-300">
          {currentUser
            ? 'Complete your first practice test to see your accuracy, pace, and subject progress.'
            : 'Sign in and complete a practice test to start tracking your progress.'}
        </p>
      )}
    </section>
  );
}
