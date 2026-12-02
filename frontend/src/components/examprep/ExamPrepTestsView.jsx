import { pickPracticeQuestions } from '../../utils/studyProgress';
import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  Target,
  Play,
  Clock,
  BookOpen,
  Layers,
  Trash2,
  Search,
  Plus,
  Flame,
  CheckCircle2,
  BarChart3,
  RotateCcw
} from 'lucide-react';

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '0s';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

export default function ExamPrepTestsView({
  mobileFilters,
  tests = [],
  attempts = [],
  loading = false,
  selectedSubjectIds = ['all'],
  isAllSelected = true,
  exam,
  dbSubjects = [],
  questions = [],
  bankStatus,
  onStartPractice,
  onOpenLatestResult,
  onReviewMistakes,
  onLaunchExam,
  onReviewAttempt,
  onOpenGenerateModal,
  onDeleteTest,
  canDeleteTest
}) {
  const [practiceSubject, setPracticeSubject] = useState('all');
  const [practiceTopic, setPracticeTopic] = useState('');
  const availableSubjects = new Set(questions.map(question => question.subjectId));
  const subjectPool = practiceSubject === 'all' ? questions : questions.filter(question => question.subjectId === practiceSubject);
  const topicOptions = [...new Set(subjectPool.map(question => question.topic?.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const pool = practiceTopic ? subjectPool.filter(question => question.topic?.trim() === practiceTopic) : subjectPool;

  function startQuickPractice() {
    onStartPractice(pickPracticeQuestions(pool), practiceTopic ? practiceTopic + ' Practice' : 'Quick Practice');
  }

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState('all'); // 'all' | 'Hard' | 'Medium' | 'Easy'

  // Match test to its latest recorded attempt
  function getLatestAttemptForTest(test) {
    if (!attempts || attempts.length === 0) return null;
    return attempts.find((a) => {
      if (a.quiz_id && test.id && (a.quiz_id === test.id || a.quiz?.id === test.id)) return true;
      if (a.quiz_title && test.title && a.quiz_title.trim().toLowerCase() === test.title.trim().toLowerCase()) return true;
      if (a.quiz_title && test.title && (a.quiz_title.includes(test.title) || test.title.includes(a.quiz_title))) return true;
      return false;
    });
  }

  // Filter tests matching selected subjects, difficulty, and search query
  const filteredTests = useMemo(() => {
    return (tests || []).filter((test) => {
      // 1. Subject filter
      if (!isAllSelected && selectedSubjectIds.length > 0 && !selectedSubjectIds.includes('all')) {
        const testSubjectIds = (test.subjectIds || test.subject_ids || test.subjectId || '')
          .split(',')
          .map((s) => s.trim().toLowerCase());
        const hasMatchingSubject = selectedSubjectIds.some((id) =>
          testSubjectIds.includes(id.toLowerCase())
        );
        // Also check if test title contains any selected subject name
        const selectedNames = dbSubjects
          .filter((s) => selectedSubjectIds.includes(s.id))
          .map((s) => s.name.toLowerCase());
        const titleMatch = selectedNames.some((name) =>
          (test.title || '').toLowerCase().includes(name)
        );

        if (!testSubjectIds.includes('all') && !hasMatchingSubject && !titleMatch && testSubjectIds.length > 0 && testSubjectIds[0] !== '') {
          return false;
        }
      }

      // 2. Difficulty filter
      if (selectedDifficulty !== 'all') {
        if ((test.difficulty || '').toLowerCase() !== selectedDifficulty.toLowerCase()) {
          return false;
        }
      }

      // 3. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const inTitle = (test.title || '').toLowerCase().includes(q);
        const inSubjects = (test.subjectIds || test.subject_ids || '').toLowerCase().includes(q);
        if (!inTitle && !inSubjects) return false;
      }

      return true;
    });
  }, [tests, selectedSubjectIds, isAllSelected, selectedDifficulty, searchQuery, dbSubjects]);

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
      <section aria-labelledby="quick-practice-heading" className="prep-surface space-y-3 p-4">
        <div>
          <h3 id="quick-practice-heading" className="text-base font-bold text-teal-900">Quick practice</h3>
          <p className="mt-1 text-sm text-slate-300">{bankStatus === 'loading' ? 'Loading practice questions…' : bankStatus === 'unavailable'
            ? 'Practice questions couldn’t load.' : 'Choose a subject and topic for up to five questions.'}</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-36 flex-1 text-sm font-semibold text-teal-900">
            Practice subject
            <select value={practiceSubject} onChange={event => { setPracticeSubject(event.target.value); setPracticeTopic(''); }}
              className="mt-1 block min-h-10 w-full rounded-lg border border-sand-300 bg-white px-2 font-normal">
              <option value="all">All subjects</option>
              {dbSubjects.filter(subject => availableSubjects.has(subject.id)).map(subject => (
                <option key={subject.id} value={subject.id}>{subject.name}</option>
              ))}
            </select>
          </label>
          <label className="min-w-36 flex-1 text-sm font-semibold text-teal-900">
            Practice topic
            <select value={practiceTopic} disabled={!topicOptions.length} onChange={event => setPracticeTopic(event.target.value)}
              className="mt-1 block min-h-10 w-full rounded-lg border border-sand-300 bg-white px-2 font-normal">
              <option value="">All topics</option>
              {topicOptions.map(topic => <option key={topic} value={topic}>{topic}</option>)}
            </select>
          </label>
          <button type="button" disabled={!pool.length} onClick={startQuickPractice} className="prep-primary">
            {pool.length ? 'Practice ' + Math.min(5, pool.length) + (pool.length === 1 ? ' question' : ' questions') : 'Practice questions'}
          </button>
        </div>
        {(onOpenLatestResult || onReviewMistakes) && <div className="flex flex-wrap gap-2">
          {onOpenLatestResult && <button type="button" onClick={onOpenLatestResult} className="prep-secondary">Latest result</button>}
          {onReviewMistakes && <button type="button" onClick={onReviewMistakes} className="prep-secondary">Review mistakes</button>}
        </div>}
      </section>
      {mobileFilters}
      <section aria-label="Timed mock tests" className="prep-surface overflow-hidden">
        <div className="space-y-3 border-b border-sand-300 p-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            {/* Title & Metadata */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 shrink-0 rounded-xl bg-[#173F3D] text-white flex items-center justify-center shadow-xs">
                <Sparkles className="w-5 h-5 text-[#FAF7F2]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-teal-900">
                    Timed mock tests
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E8DFCF] text-[#173F3D] border border-[#DCD2C0]">
                    {filteredTests.length} available
                  </span>
                </div>
                <p className="text-[11px] text-[#78716C] mt-0.5">
                  {activeSubjectTitle}
                </p>
              </div>
            </div>

            {/* Right Top Button: "+ Generate Question Test" */}
            <button
              type="button"
              onClick={onOpenGenerateModal}
              className="px-4 py-2 bg-[#173F3D] hover:bg-[#102B2A] text-white rounded-xl text-xs font-extrabold flex items-center gap-2 transition-all shadow-sm hover:scale-[1.02] cursor-pointer"
              title={'Generate a new custom test from the ' + exam.name + ' question bank'}
            >
              <Plus className="w-4 h-4 text-[#FAF7F2]" />
              <span>Generate test</span>
            </button>
          </div>

          {/* Search & Difficulty Filter Bar */}
          <div className="flex items-center gap-2 flex-wrap pt-1">
            {/* Search Input */}
            <div className="relative min-w-0 w-full sm:w-auto sm:flex-1 sm:min-w-[200px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#78716C]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search practice tests"
                placeholder="Search by title or subject"
                className="w-full pl-8 pr-3 py-1.5 bg-[#FAF7F2] border border-[#E6DFD3] rounded-xl text-xs text-[#1C1917] placeholder-[#6B655F] focus:outline-none focus:border-[#173F3D] transition-colors"
              />
            </div>

            {/* Difficulty Filter Pills */}
            <div className="flex items-center gap-1 bg-[#FAF7F2] p-1 rounded-xl border border-[#E6DFD3]">
              {['all', 'Mixed', 'Hard', 'Medium', 'Easy'].map((diff) => (
                <button
                  key={diff}
                  type="button"
                  aria-pressed={selectedDifficulty === diff}
                  onClick={() => setSelectedDifficulty(diff)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    selectedDifficulty === diff
                      ? 'bg-[#173F3D] text-white shadow-2xs'
                      : 'text-[#78716C] hover:text-[#1C1917]'
                  }`}
                >
                  {diff === 'all' ? 'All levels' : diff}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 2. Scrollable Grid of Generated Tests */}
        <div className="p-3 sm:p-4 space-y-4">
          {loading ? (
            <p role="status" className="p-3 text-sm text-slate-300">Loading practice tests…</p>
          ) : filteredTests.length === 0 ? (
            <div className="h-72 flex flex-col items-center justify-center text-center p-6 bg-white rounded-2xl border border-[#E6DFD3] shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-[#FAF7F2] text-[#173F3D] border border-[#E6DFD3] flex items-center justify-center mb-3 shadow-2xs">
                <Layers className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-[#1C1917]">
                No tests found for {activeSubjectTitle}
              </h3>
              <p className="text-xs text-[#78716C] mt-1 max-w-sm leading-relaxed">
                Generate a custom benchmark test for this subject using questions from the {exam.name} question bank.
              </p>
              <button
                type="button"
                onClick={onOpenGenerateModal}
                className="mt-4 px-4 py-2 bg-[#173F3D] hover:bg-[#102B2A] text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Generate Test Now</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3">
              {filteredTests.map((test) => {
                // Parse questions if stored as JSON string
                let parsedQuestions = [];
                try {
                  const stored = typeof test.questions_json === 'string' ? JSON.parse(test.questions_json) : test.questions_json;
                  parsedQuestions = test.questions || (Array.isArray(stored) ? stored : stored?.questions) || [];
                } catch {
                  parsedQuestions = test.questions || [];
                }

                const totalQ = test.total_questions || test.totalQuestions || parsedQuestions.length || 10;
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

                const latestAttempt = getLatestAttemptForTest(test);
                const hasAttempted = Boolean(latestAttempt);

                return (
                  <div
                    key={test.id}
                    className="bg-white rounded-2xl border border-[#E6DFD3] p-4 shadow-xs group flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2.5">
                      {/* Top Badges Row */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Attempted Status Badge */}
                          {hasAttempted ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Attempted</span>
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FAF7F2] text-[#78716C] border border-[#E6DFD3]">
                              Unattempted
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
                            className="p-1.5 text-[#78716C] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                            title="Delete test from database"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Test Title */}
                      <h3 className="text-sm font-bold text-[#1C1917] group-hover:text-[#173F3D] transition-colors leading-snug">
                        {test.title}
                      </h3>

                      {/* Subject Tags */}
                      {test.subject_ids && (
                        <p className="text-[11px] text-[#78716C] truncate">
                          Subjects: {test.subject_ids}
                        </p>
                      )}

                      {/* Latest Attempt Performance Banner */}
                      {hasAttempted && (
                        <div className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#E6DFD3] flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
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
                        {hasAttempted ? (
                          <>
                            {/* Dedicated Analytics Option for Attempted Test */}
                            {onReviewAttempt && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onReviewAttempt(latestAttempt);
                                }}
                                className="px-3.5 py-1.5 bg-[#173F3D] hover:bg-[#102B2A] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                                title="View performance analytics and review question solutions"
                              >
                                <BarChart3 className="w-3.5 h-3.5 text-[#FAF7F2]" />
                                <span>Analytics</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onLaunchExam(quizPayload);
                              }}
                              className="px-3 py-1.5 bg-white hover:bg-[#FAF7F2] text-[#173F3D] border border-[#DCD2C0] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer"
                              title="Retake this test"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Retake</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onLaunchExam(quizPayload);
                            }}
                            className="px-3.5 py-1.5 bg-[#173F3D] hover:bg-[#102B2A] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Attempt Test</span>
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
