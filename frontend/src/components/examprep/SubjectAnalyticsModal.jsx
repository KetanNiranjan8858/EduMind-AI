import React from 'react';
import {
  BarChart3,
  X,
  Award,
  Target,
  Layers,
  TrendingUp
} from 'lucide-react';
import PrepPerformanceAnalysis from './PrepPerformanceAnalysis';
import ModalDialog from '../ModalDialog';
import { formatPace } from '../../utils/attemptMetrics';
import { getSubjectIcon } from './subjectIcons';

export default function SubjectAnalyticsModal({
  examName,
  isOpen,
  onClose,
  subjectAnalytics = [],
  prepPerformance,
  bestSubject,
  focusSubject,
  attemptedSubjectIds = new Set(),
  accuracy = 0,
  totalCorrect = 0,
  totalAttempted = 0
}) {
  if (!isOpen) return null;

  return (
    <ModalDialog label={examName + ' subject performance'} onClose={onClose} className="max-w-5xl">
      <div className="ui-panel max-h-[calc(100dvh_-_1.5rem)] flex flex-col shadow-float">
        {/* Modal Header */}
        <div className="p-3 sm:p-5 border-b border-line flex items-center justify-between bg-paper">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-wash rounded-xl text-brand">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-ink">
                {examName} subject performance
              </h3>
              <p className="text-xs text-body mt-0.5">
                Detailed breakdown across {subjectAnalytics.length} subjects
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-body hover:text-ink hover:bg-wash rounded-xl transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-5">
          {prepPerformance && <PrepPerformanceAnalysis analysis={prepPerformance} />}
          {/* Summary Highlights Cards */}
          <div className="metric-strip grid grid-cols-2 lg:grid-cols-4">
            {bestSubject && <div className="min-w-0 flex flex-col justify-between p-3">
              <div className="text-[11px] text-body flex items-center justify-between mb-1">
                <span>Highest Accuracy</span>
                <Award className="w-3.5 h-3.5 text-mint-ink" />
              </div>
              <div className="text-sm font-extrabold text-mint-ink">
                {bestSubject ? bestSubject.shortName : 'No Tests Yet'}
              </div>
              <div className="text-[11px] text-muted mt-1 font-mono">
                {bestSubject
                  ? `${bestSubject.accuracy}% accuracy (${bestSubject.correct}/${bestSubject.correct + bestSubject.incorrect} scored)`
                  : 'Attempt mock tests to assess'}
              </div>
            </div>}

            {focusSubject && <div className="min-w-0 flex flex-col justify-between p-3">
              <div className="text-[11px] text-body flex items-center justify-between mb-1">
                <span>Recommended Focus</span>
                <Target className="w-3.5 h-3.5 text-amber-ink" />
              </div>
              <div className="text-sm font-extrabold text-amber-ink">
                {focusSubject ? focusSubject.shortName : 'All Modules'}
              </div>
              <div className="text-[11px] text-muted mt-1 font-mono">
                {focusSubject?.accuracy !== null
                  ? `${focusSubject.accuracy}% accuracy (${focusSubject.incorrect} incorrect)`
                  : 'Not attempted yet'}
              </div>
            </div>}

            {/* Highlight 3: Modules Practiced */}
            <div className="min-w-0 flex flex-col justify-between p-3">
              <div className="text-[11px] text-body flex items-center justify-between mb-1">
                <span>Syllabus Coverage</span>
                <Layers className="w-3.5 h-3.5 text-brand" />
              </div>
              <div className="text-base font-extrabold text-brand font-mono">
                {attemptedSubjectIds.size} / {subjectAnalytics.length} Subjects
              </div>
              <div className="text-[11px] text-muted mt-1">
                {Math.round((attemptedSubjectIds.size / Math.max(1, subjectAnalytics.length)) * 100)}% of subjects attempted
              </div>
            </div>

            {/* Highlight 4: Global Accuracy */}
            <div className="min-w-0 flex flex-col justify-between p-3">
              <div className="text-[11px] text-body flex items-center justify-between mb-1">
                <span>Mock test accuracy</span>
                <TrendingUp className="w-3.5 h-3.5 text-brand" />
              </div>
              <div className="text-base font-extrabold text-brand font-mono">
                {totalAttempted && accuracy !== null ? accuracy + '%' : '—'}
              </div>
              <div className="text-[11px] text-muted mt-1 font-mono">
                {totalCorrect} Correct / {totalAttempted} Attempted
              </div>
            </div>
          </div>

          {/* Subject Analytics Table */}
          <div className="space-y-3">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-body">
                Subject-by-Subject Score & Speed Breakdown
              </h4>
              <p className="mt-1 text-[11px] text-body">Coverage counts each question once. Accuracy uses scored answers. Mock pace includes skipped questions and uses recorded time per question.</p>
            </div>

            <div tabIndex={0} role="region" aria-label="Scores and pace by subject" className="overflow-x-auto rounded-2xl border border-line bg-canvas">
              <table className="w-full min-w-[44rem] text-left text-xs text-body">
                <thead className="bg-paper border-b border-line text-[11px] font-bold text-body uppercase tracking-wider font-mono">
                  <tr>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-3">Tests Taken</th>
                    <th className="py-3 px-3">Questions</th>
                    <th className="py-3 px-4">Accuracy</th>
                    <th className="py-3 px-3">Breakdown</th>
                    <th className="py-3 px-3">Mock time / question</th>
                    <th className="py-3 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/80">
                  {subjectAnalytics.map((s) => {
                    const IconComp = getSubjectIcon(s.id);
                    return (
                      <tr
                        key={s.id}
                        className="hover:bg-wash/40 transition-colors"
                      >
                        {/* Subject Name & Icon */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-paper border border-line flex items-center justify-center text-body shrink-0">
                              <IconComp className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <div className="font-bold text-ink text-xs">
                                {s.name}
                              </div>
                              <div className="text-[11px] text-muted font-mono">
                                {s.bankQuestionsCount} Questions in bank
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Tests Taken */}
                        <td className="py-3 px-3 font-mono text-ink">
                          {s.attemptsCount}
                        </td>

                        {/* Questions Attempted / Bank */}
                        <td className="py-3 px-3 font-mono">
                          <span className="text-ink font-bold">{s.attempted}</span>
                          <span className="text-muted"> / {s.bankQuestionsCount}</span>
                        </td>

                        {/* Accuracy with progress bar */}
                        <td className="py-3 px-4">
                          <div className="w-28 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-mono">
                              <span
                                className={`font-bold ${
                                  s.accuracy >= 75
                                    ? 'text-mint-ink'
                                    : s.accuracy >= 50
                                    ? 'text-brand'
                                    : s.accuracy !== null
                                    ? 'text-amber-ink'
                                    : 'text-muted'
                                }`}
                              >
                                {s.accuracy === null ? '—' : s.accuracy + '%'}
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-line overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  s.accuracy >= 75
                                    ? 'bg-mint'
                                    : s.accuracy >= 50
                                    ? 'bg-button'
                                    : s.accuracy !== null
                                    ? 'bg-amber'
                                    : 'bg-line'
                                }`}
                                style={{ width: `${s.accuracy ?? 0}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        {/* Correct / Incorrect breakdown */}
                        <td className="py-3 px-3 font-mono text-[11px]">
                          {s.accuracy !== null ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-mint-ink font-semibold">
                                ✓{s.correct}
                              </span>
                              <span className="text-muted">|</span>
                              <span className="text-error font-semibold">
                                ✗{s.incorrect}
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>

                        {/* Average Pace */}
                        <td className="py-3 px-3 font-mono text-body">
                          {formatPace(s.avgTime)}
                        </td>

                        {/* Status Badge */}
                        <td className="py-3 px-3">
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                              s.statusColor === 'emerald'
                                ? 'bg-mint-wash text-mint-ink border-mint-edge/30'
                                : s.statusColor === 'blue'
                                ? 'bg-wash text-brand border-brand/30'
                                : s.statusColor === 'amber'
                                ? 'bg-amber-wash text-amber-ink border-amber-edge/30'
                                : 'bg-line text-body border-line'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-3 sm:p-4 border-t border-line bg-canvas flex items-center justify-between gap-2">
          <span className="text-xs text-body">
            Subject scores include practice and timed mocks.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-line hover:bg-wash text-ink rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
