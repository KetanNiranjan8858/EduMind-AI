import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Clock,
  BarChart3,
  Loader2
} from 'lucide-react';
import ModalDialog from '../ModalDialog';
import { fetchStudentPerformance } from '../../utils/api';
import StudentProfileFields from '../StudentProfileFields';
import DailyQuestionActivity from '../examprep/DailyQuestionActivity';
import { formatTime } from '../../utils/helpers';

export default function StudentDetailModal({
  isOpen,
  onClose,
  studentId,
  examId
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!isOpen || !studentId) return;
    let current = true;
    setLoading(true);
    setData(null);
    setErrorMsg('');
    fetchStudentPerformance(studentId, examId).then(res => {
      if (current) setData(res);
    }).catch(err => {
      if (current) setErrorMsg(err.message || 'Failed to load student performance.');
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [isOpen, studentId, examId, retry]);

  if (!isOpen) return null;

  return (
    <ModalDialog labelledBy="student-profile-title" onClose={onClose} className="max-w-4xl">
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col bg-paper text-ink">
        {/* Header */}
        <div className="p-3 sm:p-5 border-b border-line flex items-start justify-between gap-2 bg-canvas/90 shrink-0">
          <div className="flex min-w-0 items-center gap-3">
            <div className="w-10 h-10 shrink-0 rounded-2xl bg-button flex items-center justify-center text-white font-extrabold text-sm">
              {data?.student?.name?.charAt(0).toUpperCase() || <User className="w-5 h-5" />}
            </div>
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center gap-2">
                <h3 id="student-profile-title" className="truncate text-base font-extrabold text-ink">
                  {data?.student?.name || 'Student Details'}
                </h3>
                {data?.student?.candidateId && <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-brand/20 text-brand border border-brand/30">
                  {data.student.candidateId}
                </span>}
              </div>
              <p className="mt-0.5 truncate text-xs text-body">{data?.student?.email}</p>
              <p className="mt-0.5 truncate text-xs text-body">{data?.student?.targetExam}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close student profile"
              className="p-2 text-body hover:text-ink hover:bg-wash rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-4 sm:p-6">
          {loading ? (
            <div role="status" className="py-20 flex flex-col items-center justify-center text-body">
              <Loader2 className="w-8 h-8 animate-spin text-brand mb-2" />
              <span className="text-xs font-semibold">Loading student performance...</span>
            </div>
          ) : errorMsg ? (
            <div role="alert" className="p-4 rounded-xl bg-error-wash border border-error-edge/30 text-error text-sm">
              {errorMsg} <button type="button" onClick={() => setRetry(value => value + 1)} className="underline">Retry</button>
            </div>
          ) : (
            <>
              <StudentProfileFields student={data.student} coins={data.summary?.coins} />
              <DailyQuestionActivity attempts={data.attempts.filter(attempt => attempt.category === 'examprep')}
                activity={data.practiceActivity} />
              <dl className="grid grid-cols-2 gap-4 border-y border-line py-4 sm:grid-cols-4">
                {[
                  ['Tests attempted', data.summary.totalTests],
                  ['Questions attempted', data.summary.totalAttempted, `${data.summary.totalCorrect} correct`],
                  ['Average accuracy', `${data.summary.avgAccuracy}%`],
                  ['Total time spent', formatTime(data.summary.totalTimeSpent)]
                ].map(([label, value, detail]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-body">{label}</dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums text-ink">{value}</dd>
                    {detail && <dd className="text-xs text-brand">{detail}</dd>}
                  </div>
                ))}
              </dl>

              {/* Subject Breakdown */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-error" />
                  <span>Subject Performance Breakdown</span>
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {data.subjectBreakdown.map((sub) => (
                    <div
                      key={sub.subjectId}
                      className="py-3 border-b border-line flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-ink truncate">
                            {sub.subjectName}
                          </span>
                          <span className="font-mono font-bold text-body">
                            {sub.accuracy}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-paper rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              sub.accuracy >= 70
                                ? 'bg-mint'
                                : sub.accuracy >= 40
                                ? 'bg-amber'
                                : 'bg-rose'
                            }`}
                            style={{ width: `${sub.accuracy}%` }}
                          />
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono text-[11px] text-body">
                        <span>{sub.correctQuestions}/{sub.attemptedQuestions} Qs</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Exam Attempt History Table */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-ink uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-4 h-4 text-brand" />
                  <span>Past CBT Exam Runs ({data.attempts.length})</span>
                </h4>

                {data.attempts.length === 0 ? (
                  <div className="p-8 text-center text-muted border border-line rounded-2xl bg-canvas text-xs">
                    No CBT assessments attempted yet by this candidate.
                  </div>
                ) : (
                  <div role="region" aria-label="Exam attempt history" tabIndex={0} className="border border-line rounded-2xl overflow-x-auto bg-canvas">
                    <table className="w-full min-w-[36rem] text-left text-xs">
                      <thead className="bg-canvas/80 text-body border-b border-line">
                        <tr>
                          <th className="p-3">Test Title</th>
                          <th className="p-3">Category</th>
                          <th className="p-3">Accuracy</th>
                          <th className="p-3">Score</th>
                          <th className="p-3">Time</th>
                          <th className="p-3">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60 text-body">
                        {data.attempts.map((att) => (
                          <tr key={att.id} className="hover:bg-paper/60">
                            <td className="min-w-32 p-3 font-semibold text-ink [overflow-wrap:anywhere]">
                              {att.quizTitle}
                            </td>
                            <td className="p-3">
                              <span
                                className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                                  att.category === 'examprep'
                                    ? 'bg-rose/15 border-error-edge/30 text-error'
                                    : 'bg-button/15 border-brand/30 text-ink'
                                }`}
                              >
                                {att.category === 'examprep' ? 'Exam Prep' : 'Studio'}
                              </span>
                            </td>
                            <td className="p-3 font-mono font-bold text-brand">
                              {att.accuracyPercentage}%
                            </td>
                            <td className="p-3 font-mono">
                              {att.correctCount}/{att.totalQuestions}
                            </td>
                            <td className="p-3 font-mono text-body">
                              {formatTime(att.timeTakenSeconds)}
                            </td>
                            <td className="p-3 text-[11px] text-muted">
                              {new Date(att.submittedAt).toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
