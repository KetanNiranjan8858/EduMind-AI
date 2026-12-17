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
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col bg-dark-900 text-slate-100">
        {/* Header */}
        <div className="p-3 sm:p-5 border-b border-slate-800 flex items-start justify-between gap-2 bg-dark-850/90 shrink-0">
          <div className="flex min-w-0 items-center gap-3">
            <div className="w-10 h-10 shrink-0 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center text-white shadow-md font-extrabold text-sm">
              {data?.student?.name?.charAt(0).toUpperCase() || <User className="w-5 h-5" />}
            </div>
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center gap-2">
                <h3 id="student-profile-title" className="truncate text-base font-extrabold text-slate-100">
                  {data?.student?.name || 'Student Details'}
                </h3>
                {data?.student?.candidateId && <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30">
                  {data.student.candidateId}
                </span>}
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-300">{data?.student?.email}</p>
              <p className="mt-0.5 truncate text-xs text-slate-300">{data?.student?.targetExam}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close student profile"
              className="p-2 text-slate-300 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-4 sm:p-6">
          {loading ? (
            <div role="status" className="py-20 flex flex-col items-center justify-center text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-brand-500 mb-2" />
              <span className="text-xs font-semibold">Loading student performance...</span>
            </div>
          ) : errorMsg ? (
            <div role="alert" className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-800 text-sm">
              {errorMsg} <button type="button" onClick={() => setRetry(value => value + 1)} className="underline">Retry</button>
            </div>
          ) : (
            <>
              <StudentProfileFields student={data.student} coins={data.summary?.coins} />
              <DailyQuestionActivity attempts={data.attempts.filter(attempt => attempt.category === 'examprep')}
                activity={data.practiceActivity} />
              <dl className="grid grid-cols-2 gap-4 border-y border-sand-300 py-4 sm:grid-cols-4">
                {[
                  ['Tests attempted', data.summary.totalTests],
                  ['Questions attempted', data.summary.totalAttempted, `${data.summary.totalCorrect} correct`],
                  ['Average accuracy', `${data.summary.avgAccuracy}%`],
                  ['Total time spent', formatTime(data.summary.totalTimeSpent)]
                ].map(([label, value, detail]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-slate-300">{label}</dt>
                    <dd className="mt-1 text-lg font-bold tabular-nums text-slate-100">{value}</dd>
                    {detail && <dd className="text-xs text-teal-800">{detail}</dd>}
                  </div>
                ))}
              </dl>

              {/* Subject Breakdown */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-rose-400" />
                  <span>Subject Performance Breakdown</span>
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {data.subjectBreakdown.map((sub) => (
                    <div
                      key={sub.subjectId}
                      className="p-3 rounded-2xl bg-dark-950 border border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-slate-200 truncate">
                            {sub.subjectName}
                          </span>
                          <span className="font-mono font-bold text-slate-300">
                            {sub.accuracy}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-dark-900 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              sub.accuracy >= 70
                                ? 'bg-emerald-500'
                                : sub.accuracy >= 40
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${sub.accuracy}%` }}
                          />
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono text-[10px] text-slate-400">
                        <span>{sub.correctQuestions}/{sub.attemptedQuestions} Qs</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Exam Attempt History Table */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-4 h-4 text-purple-400" />
                  <span>Past CBT Exam Runs ({data.attempts.length})</span>
                </h4>

                {data.attempts.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 border border-slate-800 rounded-2xl bg-dark-950 text-xs">
                    No CBT assessments attempted yet by this candidate.
                  </div>
                ) : (
                  <div role="region" aria-label="Exam attempt history" tabIndex={0} className="border border-slate-800 rounded-2xl overflow-x-auto bg-dark-950">
                    <table className="w-full min-w-[36rem] text-left text-xs">
                      <thead className="bg-dark-850/80 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="p-3">Test Title</th>
                          <th className="p-3">Category</th>
                          <th className="p-3">Accuracy</th>
                          <th className="p-3">Score</th>
                          <th className="p-3">Time</th>
                          <th className="p-3">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60 text-slate-300">
                        {data.attempts.map((att) => (
                          <tr key={att.id} className="hover:bg-dark-900/60">
                            <td className="min-w-32 p-3 font-semibold text-slate-100 [overflow-wrap:anywhere]">
                              {att.quizTitle}
                            </td>
                            <td className="p-3">
                              <span
                                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                                  att.category === 'examprep'
                                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-800'
                                    : 'bg-indigo-500/15 border-indigo-500/30 text-slate-100'
                                }`}
                              >
                                {att.category === 'examprep' ? 'Exam Prep' : 'Studio'}
                              </span>
                            </td>
                            <td className="p-3 font-mono font-bold text-brand-400">
                              {att.accuracyPercentage}%
                            </td>
                            <td className="p-3 font-mono">
                              {att.correctCount}/{att.totalQuestions}
                            </td>
                            <td className="p-3 font-mono text-slate-400">
                              {formatTime(att.timeTakenSeconds)}
                            </td>
                            <td className="p-3 text-[11px] text-slate-500">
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
