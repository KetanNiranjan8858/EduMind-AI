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
    <section aria-labelledby="prep-progress-heading" className="ui-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="prep-progress-heading" className="flex items-center gap-2 text-sm font-bold text-ink">
          <BarChart3 className="h-4 w-4 text-brand" /> Practice progress
        </h2>
        {mockTestsCount > 0 && (
          <button
            type="button"
            onClick={onOpenSubjectAnalytics}
            className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs font-semibold text-brand hover:bg-wash"
          >
            Subject breakdown
          </button>
        )}
      </div>
      {mockTestsCount > 0 ? (
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-3 min-[1100px]:grid-cols-5">
          {metrics.map(({ label, value, detail }) => (
            <div key={label} className="min-w-0 py-1">
              <dt className="text-xs font-medium text-body">{label}</dt>
              <dd className="mt-1 text-lg font-bold tabular-nums text-brand">{value}</dd>
              {detail && <dd className="mt-1 text-xs text-body">{detail}</dd>}
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-body">
          {currentUser
            ? 'Complete your first practice test to see your accuracy, pace, and subject progress.'
            : 'Sign in and complete a practice test to start tracking your progress.'}
        </p>
      )}
    </section>
  );
}
