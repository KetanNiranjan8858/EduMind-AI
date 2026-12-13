import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  X,
  Play,
  Clock,
  Layers,
  Flame,
  CheckCircle2,
  AlertCircle,
  Loader2,
  BookOpen
} from 'lucide-react';
import { fetchGenerationReadiness, generateExamPrepTest } from '../../utils/api';
import { attemptedBankIds } from '../../utils/dailyActivity';

export default function GenerateExamModal({
  exam,
  isOpen,
  onClose,
  selectedSubjectIds = ['all'],
  isAllSelected = true,
  subjects = [],
  questionsPool = [],
  recentPracticeRuns = [],
  onTestGenerated,
  onLaunchExam
}) {
  // Form State
  const [difficulty, setDifficulty] = useState('Mixed');
  const [selectionMode, setSelectionMode] = useState('normal');
  const [readiness, setReadiness] = useState(null);
  const [topic, setTopic] = useState('');
  const [questionCount, setQuestionCount] = useState(10);
  const [syllabusScope, setSyllabusScope] = useState(isAllSelected ? 'all' : 'selected'); // 'all' | 'selected'
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [repeatReview, setRepeatReview] = useState(null);
  const repeatPercent = repeatReview ? Math.round(100 * repeatReview.repeatCount / repeatReview.questionCount) : 0;

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    fetchGenerationReadiness(exam.id, controller.signal).then(setReadiness).catch(error => {
      if (error.name !== 'AbortError') setReadiness({ unavailable: true });
    });
    return () => controller.abort();
  }, [exam.id, isOpen]);

  const isSsc = exam.id === 'ssc_chsl';
  const fullSyllabus = exam.custom ? exam.name + ' syllabus' : isSsc ? 'Full SSC CHSL Tier I syllabus' : 'Full GATE CS/IT syllabus';
  const difficultyLevels = [
    { id: 'Mixed', label: 'Mixed', desc: 'Any available level' },
    { id: 'Hard', label: 'Hard', desc: 'Advanced practice' },
    { id: 'Medium', label: 'Medium', desc: 'Standard concept verification' },
    { id: 'Easy', label: 'Easy', desc: 'Foundational review' }
  ];

  const questionCountOptions = isSsc ? [
    { count: 5, label: '5 Questions', time: 5, desc: 'Quick drill' },
    { count: 10, label: '10 Questions', time: 10, desc: 'Short practice' },
    { count: 15, label: '15 Questions', time: 15, desc: 'Mixed practice' },
    { count: 25, label: '25 Questions', time: 25, desc: 'Sectional practice' },
    { count: 100, label: '100 Questions', time: 60, desc: 'Full-length practice' }
  ] : [
    { count: 5, label: '5 Questions', time: 15, desc: 'Quick concept drill' },
    { count: 10, label: '10 Questions', time: 25, desc: 'Sectional practice (Recommended)' },
    { count: 15, label: '15 Questions', time: 40, desc: 'Comprehensive practice' },
    { count: 25, label: '25 Questions', time: 65, desc: 'Full sectional mock' },
    { count: 65, label: '65 Questions', time: 180, desc: exam.custom ? 'Full-length practice' : 'Official GATE simulation' }
  ];

  const activeCountOption = questionCountOptions.find((o) => o.count === questionCount) || questionCountOptions[1];
  const timeLimitMinutes = activeCountOption.time;
  const scopedQuestions = syllabusScope === 'all' || selectedSubjectIds.includes('all') || !selectedSubjectIds.length
    ? questionsPool
    : questionsPool.filter(question => selectedSubjectIds.includes(question.subjectId));

  const pyqTopics = [...new Set(questionsPool.map(question => question.topic).filter(name => name?.endsWith(' PYQ')))].sort();
  const selectedTopic = pyqTopics.includes(topic) ? topic : '';
  const sourceQuestions = selectedTopic
    ? scopedQuestions.filter(question => question.topic === selectedTopic)
    : scopedQuestions;
  const availableQuestions = difficulty === 'Mixed'
    ? sourceQuestions
    : sourceQuestions.filter(question => question.difficulty?.toLowerCase() === difficulty.toLowerCase());
  const analyticsReady = Boolean(readiness?.topics?.some(topic => availableQuestions.some(question =>
    question.subjectId === topic.subjectId && question.topic?.trim().toLowerCase() === topic.topic?.trim().toLowerCase())));
  const effectiveSelectionMode = analyticsReady ? selectionMode : 'normal';

  // Active Subject Scope Description
  const activeSubjectNames = React.useMemo(() => {
    if (syllabusScope === 'all') return fullSyllabus;
    const names = subjects
      .filter((s) => selectedSubjectIds.includes(s.id))
      .map((s) => s.name);
    if (names.length === 1) return names[0];
    if (names.length > 1) return `${names.length} Selected Subjects`;
    return fullSyllabus;
  }, [syllabusScope, selectedSubjectIds, subjects, fullSyllabus]);

  async function handleGenerate(andLaunch = false, repeatMode) {
    if (generating) return;
    setGenerating(true);
    setError(null);

    const targetSubjectIds = syllabusScope === 'all'
      ? ['all']
      : selectedSubjectIds.length > 0 ? selectedSubjectIds : ['all'];

    try {
      const res = await generateExamPrepTest({
        examId: exam.id,
        subjectIds: targetSubjectIds,
        topic: selectedTopic || undefined,
        difficulty,
        selectionMode: effectiveSelectionMode,
        questionCount,
        timeLimitMinutes,
        recentAttemptedIds: attemptedBankIds(recentPracticeRuns),
        repeatMode
      });

      if (res.repeatReview) {
        setRepeatReview({ ...res.repeatReview, andLaunch });
        return;
      }

      onTestGenerated?.({ ...res.quiz, subjectIds: targetSubjectIds.join(',') });
      onClose();
      if (andLaunch) onLaunchExam?.(res.quiz);
    } catch (err) {
      setError(err.message || 'Could not generate this mock test.');
    } finally {
      setGenerating(false);
    }
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#E6DFD3] rounded-3xl w-full max-w-xl flex flex-col shadow-2xl overflow-hidden font-sans">
        {/* Modal Header */}
        <div className="p-5 border-b border-[#E6DFD3] bg-[#FAF7F2] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#173F3D] text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-5 h-5 text-[#FAF7F2]" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#1C1917] tracking-tight">
                Generate Question Test
              </h3>
              <p className="text-xs text-[#78716C] mt-0.5">
                Pick questions from the Admin Database to generate a benchmark mock test.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#78716C] hover:text-[#1C1917] hover:bg-white rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {repeatReview ? (
          <div className="space-y-4 p-4 sm:p-6">
            <section role={repeatPercent >= 50 ? 'alert' : 'status'} className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <h4 className="font-bold">{repeatReview.repeatCount === repeatReview.questionCount ? 'You’ve attempted every matching question' : repeatPercent >= 50 ? 'Spoiler alert: many questions would repeat' : 'New questions are running low'}</h4>
              <p>{repeatReview.repeatCount} of {repeatReview.questionCount} questions ({repeatPercent}%) in this test would be questions you’ve already attempted.</p>
              <p>Change the subjects or difficulty to look for more new questions.</p>
            </section>
            {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
            <div className="flex flex-wrap gap-2">
              {repeatReview.recommendedCount > 0 && <button type="button" disabled={generating} className="prep-primary"
                onClick={() => handleGenerate(repeatReview.andLaunch, 'limited')}>Use {repeatReview.recommendedCount} questions</button>}
              <button type="button" disabled={generating} className="prep-secondary" onClick={() => handleGenerate(repeatReview.andLaunch, 'full')}>Continue with repeats</button>
              <button type="button" disabled={generating} className="prep-secondary" onClick={() => { setRepeatReview(null); setError(null); }}>Change settings</button>
            </div>
          </div>
        ) : <>
        {/* Modal Form Body */}
        <div className="p-6 space-y-5 overflow-y-auto max-h-[75vh]">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {pyqTopics.length > 0 && (
            <label className="block space-y-2 text-sm font-bold text-[#1C1917]">
              <span>Question source</span>
              <select className="w-full rounded-lg border border-[#E6DFD3] bg-white p-2.5 font-normal"
                value={selectedTopic} onChange={event => { setTopic(event.target.value); setError(null); }}>
                <option value="">All questions</option>
                {pyqTopics.map(name => <option value={name} key={name}>{name}</option>)}
              </select>
            </label>
          )}

          {/* 1. Syllabus Scope */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-[#1C1917] flex items-center gap-1.5 uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5 text-[#173F3D]" />
              Syllabus Scope
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSyllabusScope('selected')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  syllabusScope === 'selected'
                    ? 'bg-[#173F3D] text-white border-[#173F3D] shadow-xs'
                    : 'bg-[#FAF7F2] border-[#E6DFD3] text-[#1C1917] hover:bg-[#F2EAE0]'
                }`}
              >
                <div className="text-xs font-bold truncate">Selected Subject(s)</div>
                <div className={`text-[10px] mt-0.5 truncate ${syllabusScope === 'selected' ? 'text-[#FAF7F2]' : 'text-[#78716C]'}`}>
                  {activeSubjectNames}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSyllabusScope('all')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  syllabusScope === 'all'
                    ? 'bg-[#173F3D] text-white border-[#173F3D] shadow-xs'
                    : 'bg-[#FAF7F2] border-[#E6DFD3] text-[#1C1917] hover:bg-[#F2EAE0]'
                }`}
              >
                <div className="text-xs font-bold">All {subjects.filter(subject => subject.id !== 'all').length} subjects</div>
                <div className={`text-[10px] mt-0.5 ${syllabusScope === 'all' ? 'text-[#FAF7F2]' : 'text-[#78716C]'}`}>
                  Full syllabus benchmark
                </div>
              </button>
            </div>
          </div>

          <fieldset className="rounded-xl border border-sand-300 px-3 pb-3">
            <legend className="px-1 text-sm font-semibold">Question selection</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2 py-1 text-sm">
              <label className="inline-flex items-center gap-2">
                <input type="radio" name="selection-mode" checked={effectiveSelectionMode === 'normal'}
                  onChange={() => setSelectionMode('normal')} /> Normal
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="radio" name="selection-mode" checked={effectiveSelectionMode === 'analytics'}
                  onChange={() => setSelectionMode('analytics')} disabled={!analyticsReady} /> Analytics-based
              </label>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              {analyticsReady ? 'Prioritizes topics where your recent answers need more work.' :
                readiness?.unavailable ? 'Topic analytics are temporarily unavailable.' : readiness ?
                  'Answer 15 different questions in a topic in this selection to unlock.' : 'Checking your topic history…'}
            </p>
          </fieldset>
          {/* 2. Question Difficulty (Crucial: "ask for question and difficulty") */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#1C1917] flex items-center gap-1.5 uppercase tracking-wider">
                <Flame className="w-3.5 h-3.5 text-[#173F3D]" />
                Select Difficulty Level
              </label>
              <span className="text-[10px] text-[#173F3D] font-bold">
                Target: {difficulty}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {difficultyLevels.map((lvl) => {
                const isSelected = difficulty === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setDifficulty(lvl.id)}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#173F3D] text-white border-[#173F3D] shadow-xs'
                        : 'bg-[#FAF7F2] border-[#E6DFD3] text-[#1C1917] hover:bg-[#F2EAE0]'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center justify-center gap-1">
                      <span>{lvl.label}</span>
                    </div>
                    <div className={`text-[10px] mt-0.5 truncate ${isSelected ? 'text-[#FAF7F2]' : 'text-[#78716C]'}`}>
                      {lvl.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            {difficulty === 'Hard' && (
              <div className="p-2.5 rounded-xl bg-[#E5ECEB] border border-[#C9DCDA] text-[11px] text-[#173F3D]">
                Only Hard questions are included at this level.
              </div>
            )}
          </div>

          {/* 3. Number of Questions ("ask for question") */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label className="font-bold text-[#1C1917] flex items-center gap-1.5 uppercase tracking-wider">
                <BookOpen className="w-3.5 h-3.5 text-[#173F3D]" />
                Number of Questions
              </label>
              <span className="font-bold text-[#173F3D]">
                {questionCount} Questions ({timeLimitMinutes} Mins)
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {questionCountOptions.map((opt) => (
                <button
                  key={opt.count}
                  type="button"
                  onClick={() => setQuestionCount(opt.count)}
                  className={`py-2 px-1 rounded-xl text-xs font-bold border transition-all text-center cursor-pointer ${
                    questionCount === opt.count
                      ? 'bg-[#173F3D] text-white border-[#173F3D] shadow-xs'
                      : 'bg-[#FAF7F2] border-[#E6DFD3] text-[#1C1917] hover:bg-[#F2EAE0]'
                  }`}
                >
                  <div>{opt.count} Qs</div>
                  <div className={`text-[9px] font-normal ${questionCount === opt.count ? 'text-[#FAF7F2]' : 'text-[#78716C]'}`}>
                    {opt.time}m
                  </div>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-[#78716C] pt-1">
              <Clock className="w-3.5 h-3.5 text-[#173F3D]" />
              <span>The timer is set to {timeLimitMinutes} minutes. {availableQuestions.length < questionCount && ("Matching questions in the bank: " + availableQuestions.length + ".")}</span>
            </div>
          </div>
        </div>

        {/* Modal Footer with Action Buttons */}
        <div className="p-5 border-t border-[#E6DFD3] bg-[#FAF7F2] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-[#F2EAE0] text-[#1C1917] border border-[#DCD2C0] rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-2xs"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerate(false)}
              className="px-4 py-2 bg-white hover:bg-[#F2EAE0] text-[#173F3D] border border-[#173F3D] rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              Generate to Dashboard
            </button>

            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerate(true)}
              className="px-5 py-2 bg-[#173F3D] hover:bg-[#102B2A] text-white rounded-xl text-xs font-extrabold flex items-center gap-2 transition-all shadow-sm cursor-pointer"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Generate & Attempt Now</span>
                </>
              )}
            </button>
          </div>
        </div>
        </>}
      </div>
    </div>
  );
}
