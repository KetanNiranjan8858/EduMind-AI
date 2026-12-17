import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  Play,
  Clock,
  Layers,
  Trash2,
  Search,
  Plus,
  CheckCircle2,
  BarChart3,
  RotateCcw
} from 'lucide-react';
import { filterPracticeTests, indexPracticeTests } from './practiceTests';

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '0s';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

export default function ExamPrepTestsView({
  tests = [],
  attempts = [],
  loading = false,
  historyError,
  loadError,
  onSelectAll,
  selectedSubjectIds = ['all'],
  isAllSelected = true,
  exam,
  dbSubjects = [],
  resumeTestId,
  onResumeExam,
  onLaunchExam,
  onReviewAttempt,
  onOpenGenerateModal,
  onDeleteTest,
  canDeleteTest
}) {
  const [searchQuery, setSearchQuery] = useState('');

  const index = useMemo(() => indexPracticeTests(tests, attempts, dbSubjects), [tests, attempts, dbSubjects]);
  const filteredTests = filterPracticeTests(index, selectedSubjectIds, searchQuery);
  const currentTest = onResumeExam && resumeTestId != null
    ? filteredTests.find(({ test }) => String(test.id) === String(resumeTestId))?.test
    : undefined;
  const noSubjects = !selectedSubjectIds.length;

  const activeSubjectTitle = useMemo(() => {
    if (isAllSelected) return 'All ' + exam.name + ' subjects';
    const names = dbSubjects
      .filter((s) => selectedSubjectIds.includes(s.id))
      .map((s) => s.name);
    if (names.length === 1) return names[0];
    if (names.length > 1) return `${names.length} Selected Subjects`;
    return exam.name;
  }, [isAllSelected, selectedSubjectIds, dbSubjects, exam]);

  return (
    <div className="min-w-0 space-y-3">
      <section aria-label="Timed mock tests" className="prep-surface overflow-hidden">
        <div className="space-y-3 border-b border-sand-300 p-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            {/* Title & Metadata */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 shrink-0 rounded-xl bg-[#173F3D] text-white flex items-center justify-center shadow-xs">
                <Sparkles className="w-5 h-5 text-[#FAF7F2]" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-teal-900">
                    Timed mock tests
                  </h3>
                  {!loading && !loadError && <span role="status" className="text-xs font-semibold text-teal-800">
                    {filteredTests.length} available
                  </span>}
                </div>
                <p className="text-[11px] text-[#78716C] mt-0.5">
                  {activeSubjectTitle}
                </p>
              </div>
            </div>

            {onResumeExam && !currentTest && (
              <button type="button" className="prep-secondary" onClick={onResumeExam}>
                <Play size={16} aria-hidden="true" /> Resume mock
              </button>
            )}
            <button
              type="button"
              disabled={loading || noSubjects}
              onClick={onOpenGenerateModal}
              className="prep-primary disabled:opacity-50"
              title={'Generate a new custom test from the ' + exam.name + ' question bank'}
            >
              <Plus className="w-4 h-4 text-[#FAF7F2]" />
              <span>Generate test</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap pt-1">
            {/* Search Input */}
            <div className="relative min-w-0 w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#78716C]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search practice tests"
                placeholder="Search by title or subject"
                className="min-h-11 w-full pl-9 pr-3 py-1.5 bg-[#FAF7F2] border border-[#E6DFD3] rounded-xl text-sm text-[#1C1917] placeholder-[#6B655F] focus:border-[#173F3D] transition-colors"
              />
            </div>

          </div>
        </div>

        {/* 2. Scrollable Grid of Generated Tests */}
        <div className="p-3 sm:p-4 space-y-4">
          {tests.length > 0 && loadError}
          {loading ? (
            <p role="status" className="p-3 text-sm text-slate-300">Loading practice tests…</p>
          ) : noSubjects ? (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p role="status">Select a subject to see or generate tests.</p>
              <button type="button" className="prep-secondary" onClick={onSelectAll}>Select all subjects</button>
            </div>
          ) : loadError && !tests.length ? loadError : filteredTests.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-6">
              <div className="w-12 h-12 rounded-2xl bg-[#FAF7F2] text-[#173F3D] border border-[#E6DFD3] flex items-center justify-center mb-3 shadow-2xs">
                <Layers className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-[#1C1917]">
                {searchQuery.trim() ? 'No matching tests' : 'No tests found for ' + activeSubjectTitle}
              </h3>
              <p className="text-xs text-[#78716C] mt-1 max-w-sm leading-relaxed">
                {searchQuery.trim() ? 'Try a different title or subject.' : 'Create a timed mock using the ' + exam.name + ' question bank.'}
              </p>
              <button
                type="button"
                onClick={searchQuery.trim() ? () => setSearchQuery('') : onOpenGenerateModal}
                className="prep-secondary mt-4"
              >
                {searchQuery.trim() ? 'Clear search' : 'Generate test'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3">
              {filteredTests.map(({ test, names, latestAttempt }) => {
                // Parse questions if stored as JSON string
                let parsedQuestions = [];
                try {
                  const stored = typeof test.questions_json === 'string' ? JSON.parse(test.questions_json) : test.questions_json;
                  parsedQuestions = test.questions || (Array.isArray(stored) ? stored : stored?.questions) || [];
                } catch {
                  parsedQuestions = test.questions || [];
                }

                const hasQuestions = Array.isArray(parsedQuestions) && parsedQuestions.length > 0;
                const totalQ = hasQuestions ? parsedQuestions.length : 0;
                const timeLimit = test.time_limit_minutes || test.timeLimitMinutes || 25;
                const diff = test.difficulty || 'Hard';

                // Build normalized quiz object to launch
                const quizPayload = {
                  id: test.id,
                  weeklyChallenge: test.weeklyChallenge,
                  track: test.examId || test.exam_id || test.track || exam.id,
                  subject: test.title,
                  quizTitle: test.title,
                  difficulty: diff,
                  totalQuestions: totalQ,
                  timeLimitMinutes: timeLimit,
                  description: test.title,
                  topics: [],
                  questions: parsedQuestions
                };

                const hasAttempted = Boolean(latestAttempt);

                return (
                  <div
                    key={test.id}
                    className="min-w-0 bg-white rounded-2xl border border-[#E6DFD3] p-3 sm:p-4 group flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2.5">
                      {/* Top Badges Row */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Attempted Status Badge */}
                          {test === currentTest ? (
                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-800">
                              In progress
                            </span>
                          ) : hasAttempted ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Attempted</span>
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FAF7F2] text-[#78716C] border border-[#E6DFD3]">
                              {historyError ? 'History unavailable' : 'Unattempted'}
                            </span>
                          )}

                          <span
                            className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                              diff.toLowerCase() === 'hard'
                                ? 'bg-[#E8DFCF] text-[#173F3D] border-[#DCD2C0]'
                                : diff.toLowerCase() === 'medium'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {diff}
                          </span>

                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FAF7F2] text-[#78716C] border border-[#E6DFD3]">
                            {totalQ} Qs
                          </span>

                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FAF7F2] text-[#78716C] border border-[#E6DFD3] flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[#173F3D]" />
                            <span>{timeLimit}m</span>
                          </span>
                        </div>

                        {/* Delete Action Button */}
                        {onDeleteTest && canDeleteTest?.(test) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteTest(test.id, test.title);
                            }}
                            aria-label={'Delete ' + test.title}
                            className="p-2.5 text-[#78716C] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Delete test"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Test Title */}
                      <h3 className="break-words text-sm font-bold text-[#1C1917] group-hover:text-[#173F3D] transition-colors leading-snug">
                        {test.title}
                      </h3>

                      {/* Subject Tags */}
                      {names && <p className="break-words text-xs text-slate-300">{names}</p>}
                      {!hasQuestions && <p className="text-xs text-rose-800">Questions unavailable for this test.</p>}

                      {/* Latest Attempt Performance Banner */}
                      {hasAttempted && (
                        <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[#78716C]">Latest Score:</span>
                            <strong className="text-[#173F3D] font-bold">
                              {latestAttempt.correct_count} / {latestAttempt.total_questions} ({latestAttempt.accuracy_percentage}%)
                            </strong>
                          </div>
                          <span className="text-[10px] text-[#78716C] font-mono">
                            Time: {formatDuration(latestAttempt.time_taken_seconds)}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Card Bottom CTA Row */}
                    <div className="pt-3 border-t border-[#E6DFD3] flex items-center justify-end gap-2 flex-wrap">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {hasAttempted && onReviewAttempt && (
                          <button type="button" className={test === currentTest ? 'prep-secondary' : 'prep-primary'}
                            onClick={() => onReviewAttempt(latestAttempt)} title="Review the last submitted attempt">
                            <BarChart3 size={16} aria-hidden="true" /> Analytics
                          </button>
                        )}
                        <button type="button" disabled={!hasQuestions} onClick={() => onLaunchExam(quizPayload)}
                          className={hasAttempted || test === currentTest ? 'prep-secondary' : 'prep-primary'}>
                          {hasAttempted || test === currentTest ? <RotateCcw size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                          {test === currentTest ? 'Start over' : hasAttempted ? 'Retake' : 'Attempt Test'}
                        </button>
                        {test === currentTest && (
                          <button type="button" className="prep-primary" onClick={onResumeExam}>
                            <Play size={16} aria-hidden="true" /> Resume mock
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
