import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  X,
  Play,
  Clock,
  Layers,
  Flame,
  AlertCircle,
  Loader2,
  BookOpen
} from 'lucide-react';
import { confirmExamPrepPayment, createExamPrepOrder, fetchExamPrepPayments, fetchGenerationReadiness, generateExamPrepTest } from '../../utils/api';
import { attemptedBankIds } from '../../utils/dailyActivity';
import ModalDialog from '../ModalDialog';

function generationId() {
  // randomUUID requires a secure context. Phone previews over LAN still have getRandomValues.
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export default function GenerateExamModal({
  exam,
  isOpen,
  onClose,
  selectedSubjectIds = ['all'],
  isAllSelected = true,
  subjects = [],
  questionsPool = [],
  recentPracticeRuns = [],
  isAdmin = false,
  onTestGenerated,
  onLaunchExam
}) {
  // Form State
  const [difficulty, setDifficulty] = useState('Mixed');
  const [selectionMode, setSelectionMode] = useState('normal');
  const [readiness, setReadiness] = useState(null);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(exam.id === 'ssc_chsl' ? 10 : 25);
  const [questionCount, setQuestionCount] = useState(10);
  const [syllabusScope, setSyllabusScope] = useState(isAllSelected ? 'all' : 'selected'); // 'all' | 'selected'
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [repeatReview, setRepeatReview] = useState(null);
  const [paymentInfo, setPaymentInfo] = useState(null);
  const [checkout, setCheckout] = useState(null);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState('');
  const [buying, setBuying] = useState(false);
  const generation = React.useRef(null);
  const feedback = React.useRef(null);
  useEffect(() => {
    if (error || paymentStatus) feedback.current?.scrollIntoView({ block: 'nearest' });
  }, [error, paymentStatus]);
  const paidGeneration = Boolean(paymentInfo?.enabled && !isAdmin);
  const repeatPercent = repeatReview ? Math.round(100 * repeatReview.repeatCount / repeatReview.questionCount) : 0;

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    fetchGenerationReadiness(exam.id, controller.signal).then(setReadiness).catch(error => {
      if (error.name !== 'AbortError') setReadiness({ unavailable: true });
    });
    return () => controller.abort();
  }, [exam.id, isOpen]);

  useEffect(() => {
    if (!isOpen || isAdmin) return;
    const controller = new AbortController();
    fetchExamPrepPayments(controller.signal).then(setPaymentInfo).catch(error => {
      if (error.name !== 'AbortError') setPaymentInfo(null);
    });
    return () => controller.abort();
  }, [exam.id, isAdmin, isOpen]);

  const isSsc = exam.id === 'ssc_chsl';
  const fullSyllabus = exam.custom ? exam.name + ' syllabus' : isSsc ? 'Full SSC CHSL Tier I syllabus' : 'Full GATE CS/IT syllabus';
  const difficultyLevels = [
    { id: 'Mixed', label: 'Mixed', desc: 'Any available level' },
    { id: 'Hard', label: 'Hard', desc: 'Advanced practice' },
    { id: 'Medium', label: 'Medium', desc: 'Standard concept verification' },
    { id: 'Easy', label: 'Easy', desc: 'Foundational review' }
  ];

  const validTime = Number.isInteger(timeLimitMinutes) && timeLimitMinutes >= 1 && timeLimitMinutes <= 300;
  const validCount = Number.isInteger(questionCount) && questionCount >= 1 && questionCount <= 100;
  const scopedQuestions = syllabusScope === 'all' || selectedSubjectIds.includes('all') || !selectedSubjectIds.length
    ? questionsPool
    : questionsPool.filter(question => selectedSubjectIds.includes(question.subjectId));

  const availableQuestions = difficulty === 'Mixed'
    ? scopedQuestions
    : scopedQuestions.filter(question => question.difficulty?.toLowerCase() === difficulty.toLowerCase());
  const analyticsReady = Boolean(readiness?.topics?.some(topic => availableQuestions.some(question =>
    question.subjectId === topic.subjectId && question.topic?.trim().toLowerCase() === topic.topic?.trim().toLowerCase())));
  const effectiveSelectionMode = analyticsReady ? selectionMode : 'normal';

  // Active Subject Scope Description
  const activeSubjectNames = React.useMemo(() => {
    if (selectedSubjectIds.includes('all')) return fullSyllabus;
    const names = subjects
      .filter((s) => selectedSubjectIds.includes(s.id))
      .map((s) => s.name);
    if (names.length === 1) return names[0];
    if (names.length > 1) return `${names.length} Selected Subjects`;
    return fullSyllabus;
  }, [selectedSubjectIds, subjects, fullSyllabus]);

  async function handleGenerate(andLaunch = false, repeatMode) {
    if (generating || !validCount || !validTime) return;
    setGenerating(true);
    setError(null);

    const targetSubjectIds = syllabusScope === 'all'
      ? ['all']
      : selectedSubjectIds.length > 0 ? selectedSubjectIds : ['all'];
    const settings = JSON.stringify([exam.id, targetSubjectIds, difficulty, questionCount, timeLimitMinutes, repeatMode, effectiveSelectionMode]);
    try {
      if (generation.current?.settings !== settings) {
        generation.current = { settings, id: generationId() };
      }
      const res = await generateExamPrepTest({
        examId: exam.id,
        subjectIds: targetSubjectIds,
        difficulty,
        selectionMode: effectiveSelectionMode,
        questionCount,
        timeLimitMinutes,
        recentAttemptedIds: attemptedBankIds(recentPracticeRuns),
        repeatMode,
        generationId: generation.current.id
      });

      if (res.repeatReview) {
        setRepeatReview({ ...res.repeatReview, andLaunch });
        return;
      }

      if (res.insufficientQuestions) {
        const { remainingQuestions, neededQuestions } = res.insufficientQuestions;
        try {
          setPaymentInfo(await fetchExamPrepPayments());
          setBuying(true);
        } catch {
          setPaymentInfo(info => info && { ...info, remainingQuestions });
        }
        setError(`This mock needs ${neededQuestions} questions. You have ${remainingQuestions} left.`);
        return;
      }
      finishTest({ ...res.quiz, subjectIds: targetSubjectIds.join(',') }, andLaunch);
    } catch (err) {
      setError(err.message || 'Could not generate this mock test.');
    } finally {
      setGenerating(false);
    }
  }

  function finishTest(quiz, andLaunch) {
    onTestGenerated?.(quiz);
    onClose();
    if (andLaunch) onLaunchExam?.(quiz);
  }

  async function choosePackage(questionCount) {
    if (checkingPayment) return;
    setCheckingPayment(true);
    setError(null);
    try {
      const { checkout: order } = await createExamPrepOrder(questionCount);
      setCheckout(order);
      setPaymentInfo(info => ({ ...info, pending: [order, ...info.pending.filter(item => item.id !== order.id)] }));
    } catch (err) {
      setError(err.message || 'Could not prepare the package checkout.');
    } finally {
      setCheckingPayment(false);
    }
  }

  async function handlePayment(openCheckout) {
    if (checkingPayment) return;
    setCheckingPayment(true);
    setError(null);
    setPaymentStatus('');
    try {
      let result = await confirmExamPrepPayment(checkout.id);
      if (openCheckout && result.status !== 'paid') {
        const { openRazorpayCheckout } = await import('../../utils/razorpayCheckout');
        const confirmation = await openRazorpayCheckout(checkout);
        result = await confirmExamPrepPayment(checkout.id, confirmation || {});
      }
      if (result.status === 'paid') {
        setPaymentInfo(info => ({ ...info, remainingQuestions: result.remainingQuestions,
          pending: info.pending.filter(order => order.id !== checkout.id) }));
        setCheckout(null);
        setBuying(false);
        setPaymentStatus(`Payment confirmed. You now have ${result.remainingQuestions} questions available.`);
      } else {
        setPaymentStatus('Payment hasn’t been confirmed yet. If you already paid, check the status again before paying.');
      }
    } catch (err) {
      setError(err.message || 'Could not confirm your payment. Check the status again before paying.');
    } finally {
      setCheckingPayment(false);
    }
  }

  function returnToPackages() {
    setCheckout(null);
    setError(null);
    setPaymentStatus('');
  }

  if (!isOpen) return null;

  const content = (
      <div className="bg-white border border-[#E6DFD3] rounded-2xl w-full max-w-xl max-h-[calc(100dvh_-_1.5rem)] flex flex-col shadow-2xl overflow-y-auto font-sans">
        {/* Modal Header */}
        <div className="shrink-0 p-3 sm:p-5 border-b border-[#E6DFD3] bg-[#FAF7F2] flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex shrink-0 w-10 h-10 rounded-xl bg-[#173F3D] text-white items-center justify-center shadow-xs">
              <Sparkles className="w-5 h-5 text-[#FAF7F2]" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#1C1917] tracking-tight">
                Generate test
              </h3>
              <p className="text-xs text-[#78716C] mt-0.5">
                Choose your subjects, difficulty and test length.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={generating || checkingPayment}
            aria-label="Close test generator"
            className="p-2 text-[#78716C] hover:text-[#1C1917] hover:bg-white rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {checkout ? (
          <section aria-label="Review payment" className="space-y-4 p-4 sm:p-6">
            <div className="rounded-xl border border-[#C9DCDA] bg-[#E5ECEB] p-4 text-[#173F3D]">
              <h4 className="font-bold">Question package</h4>
              <div className="mt-2 flex items-center justify-between gap-3">
                <p>{checkout.questionCount} questions</p>
                <strong className="text-2xl">₹{checkout.amount / 100}</strong>
              </div>
              <p className="mt-2 text-sm">₹1 per 3 questions. Retake saved mocks for free.</p>
              {checkout.testMode && <p className="mt-2 text-sm font-semibold">Razorpay test mode. Use test payment details.</p>}
            </div>
            {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
            {paymentStatus && <p role="status" className="text-sm text-[#173F3D]">{paymentStatus}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={checkingPayment} className="prep-primary" onClick={() => handlePayment(true)}>
                {checkingPayment ? 'Checking payment…' : 'Pay ₹' + checkout.amount / 100 + ' with Razorpay'}
              </button>
              <button type="button" disabled={checkingPayment} className="prep-secondary" onClick={() => handlePayment(false)}>Check payment status</button>
              <button type="button" disabled={checkingPayment} className="prep-secondary" onClick={returnToPackages}>Back to packages</button>
            </div>
          </section>
        ) : buying && paymentInfo ? (
          <section aria-label="Buy question packages" className="max-h-[70vh] space-y-4 overflow-y-auto p-4 sm:p-6">
            <h4 className="font-bold text-[#173F3D]">Buy question credits</h4>
            <p className="text-sm">₹1 per 3 questions. Use one credit for each question in a new mock and retake saved mocks for free.</p>
            {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
            {!paymentInfo.available && <p role="status" className="text-sm">Package checkout is temporarily unavailable.</p>}
            <div className="grid grid-cols-2 gap-2">
              {paymentInfo.packages.map(pack => (
                <button key={pack.questionCount} type="button" className="prep-secondary justify-between"
                  disabled={checkingPayment || !paymentInfo.available} onClick={() => choosePackage(pack.questionCount)}>
                  <span>{pack.questionCount} questions</span><strong>₹{pack.amount / 100}</strong>
                </button>
              ))}
            </div>
            {paymentInfo.pending.length > 0 && (
              <details className="rounded-xl border border-[#E6DFD3] p-3 text-sm">
                <summary className="cursor-pointer font-semibold">Pending payments ({paymentInfo.pending.length})</summary>
                <ul className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                  {paymentInfo.pending.map(order => (
                    <li key={order.id}>
                      <button type="button" disabled={checkingPayment} className="prep-secondary" onClick={() => { setError(null); setCheckout(order); }}>
                        {order.questionCount} questions · ₹{order.amount / 100}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <button type="button" className="prep-secondary" disabled={checkingPayment} onClick={() => { setBuying(false); setError(null); }}>
              Back to test settings
            </button>
          </section>
        ) : repeatReview ? (
          <div className="space-y-4 p-4 sm:p-6">
            <section role={repeatPercent >= 50 ? 'alert' : 'status'} className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <h4 className="font-bold">{repeatReview.repeatCount === repeatReview.questionCount ? 'You’ve attempted every matching question' : repeatPercent >= 50 ? 'Spoiler alert: many questions would repeat' : 'New questions are running low'}</h4>
              <p>{repeatReview.repeatCount} of {repeatReview.questionCount} questions ({repeatPercent}%) in this test would be questions you’ve already attempted.</p>
              <p>Change the subjects or difficulty to look for more new questions.</p>
            </section>
            {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
            {paymentStatus && <p role="status" className="text-sm text-[#173F3D]">{paymentStatus}</p>}
            <div className="flex flex-wrap gap-2">
              {repeatReview.recommendedCount > 0 && <button type="button" disabled={generating} className="prep-primary"
                onClick={() => handleGenerate(repeatReview.andLaunch, 'limited')}>Use {repeatReview.recommendedCount} questions</button>}
              <button type="button" disabled={generating} className="prep-secondary" onClick={() => handleGenerate(repeatReview.andLaunch, 'full')}>Continue with repeats</button>
              <button type="button" disabled={generating} className="prep-secondary" onClick={() => { setRepeatReview(null); setError(null); }}>Change settings</button>
            </div>
          </div>
        ) : <>
        {/* Modal Form Body */}
        <div className="min-h-0 p-4 sm:p-6 space-y-5 overflow-y-auto overscroll-contain">
          {error && (
            <div role="alert" ref={feedback} className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}
          {paymentStatus && <p role="status" ref={feedback} className="text-sm text-[#173F3D]">{paymentStatus}</p>}
          {(paidGeneration || paymentInfo?.pending.length > 0) && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C9DCDA] bg-[#E5ECEB] p-3 text-sm text-[#173F3D]">
              <div>
                <p className="font-bold">{paymentInfo.remainingQuestions === null
                  ? 'Question balance unavailable' : paymentInfo.remainingQuestions + ' questions available'}</p>
                <p>{paymentInfo.freeQuestions} starting credits per account. Retake saved mocks for free.</p>
              </div>
              <button type="button" className="prep-secondary" disabled={generating}
                onClick={() => { setError(null); setBuying(true); }}>Question packages</button>
            </section>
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
                aria-pressed={syllabusScope === 'selected'}
                onClick={() => setSyllabusScope('selected')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  syllabusScope === 'selected'
                    ? 'bg-[#173F3D] text-white border-[#173F3D] shadow-xs'
                    : 'bg-[#FAF7F2] border-[#E6DFD3] text-[#1C1917] hover:bg-[#F2EAE0]'
                }`}
              >
                <div className="text-xs font-bold">Your selection</div>
                <div className={`text-[10px] mt-0.5 truncate ${syllabusScope === 'selected' ? 'text-[#FAF7F2]' : 'text-[#78716C]'}`}>
                  {activeSubjectNames}
                </div>
              </button>

              <button
                type="button"
                aria-pressed={syllabusScope === 'all'}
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
              Unanswered questions come first, followed by those you’ve attempted least.{' '}
              {analyticsReady ? 'Analytics also favors weaker topics when counts are equal.' :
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
                    aria-pressed={isSelected}
                    title={lvl.desc}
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

          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { label: 'Number of questions', Icon: BookOpen, value: questionCount, set: setQuestionCount,
                max: 100, options: [5, 10, 15, 25, isSsc ? 100 : 65], valid: validCount },
              { label: 'Time limit (minutes)', Icon: Clock, value: timeLimitMinutes, set: setTimeLimitMinutes,
                max: 300, options: isSsc ? [5, 10, 15, 30, 60] : [15, 25, 45, 90, 180], valid: validTime }
            ].map(({ label, Icon, value, set, max, options, valid }) => (
              <fieldset key={label} className="min-w-0 space-y-2">
                <legend className="flex items-center gap-2 text-sm font-semibold"><Icon size={16} />{label}</legend>
                <input type="number" min="1" max={max} step="1" aria-label={label} value={value || ''}
                  onChange={event => set(Number(event.target.value))} aria-invalid={!valid}
                  className="block min-h-11 w-full rounded-xl border border-sand-300 bg-white px-3 font-bold" />
                <div className="grid grid-cols-5 gap-1">
                  {options.map(n => <button key={n} type="button" aria-pressed={value === n}
                    aria-label={n + (max === 100 ? ' questions' : ' minutes')} onClick={() => set(n)}
                    className={'min-h-10 rounded-lg border text-xs font-bold ' + (value === n
                      ? 'border-teal-800 bg-teal-800 text-white' : 'border-sand-300 bg-white text-teal-900')}>{n}</button>)}
                </div>
                {!valid && <p role="alert" className="text-sm">Enter a whole number from 1 to {max}.</p>}
              </fieldset>
            ))}
          </div>
          {availableQuestions.length < questionCount &&
            <p className="text-sm">Matching questions in the bank: {availableQuestions.length}.</p>}
        </div>

        {/* Modal Footer with Action Buttons */}
        <div className="shrink-0 p-3 sm:p-5 border-t border-[#E6DFD3] bg-[#FAF7F2] flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={generating || checkingPayment}
            onClick={onClose}
            className="hidden sm:block px-4 py-2 bg-white hover:bg-[#F2EAE0] text-[#1C1917] border border-[#DCD2C0] rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-2xs"
          >
            Cancel
          </button>

          <div className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:flex">
            <button
              type="button"
              disabled={generating || !validCount || !validTime}
              onClick={() => handleGenerate(false)}
              className="px-2 sm:px-4 py-2 bg-white hover:bg-[#F2EAE0] text-[#173F3D] border border-[#173F3D] rounded-xl text-xs font-bold disabled:opacity-50"
            >
              Save for later
            </button>

            <button
              type="button"
              disabled={generating || !validCount || !validTime}
              onClick={() => handleGenerate(true)}
              className="px-2 sm:px-4 py-2 bg-[#173F3D] hover:bg-[#102B2A] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Start test</span>
                </>
              )}
            </button>
          </div>
        </div>
        </>}
      </div>
  );

  // Razorpay mounts its own checkout at document.body outside the native dialog.
  if (checkout) return (
    <div role="dialog" aria-modal="true" aria-label="Review payment"
      onKeyDown={event => { if (event.key === 'Escape' && !checkingPayment) onClose(); }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50">{content}</div>
  );
  return <ModalDialog label="Generate test" className="max-w-xl"
    onClose={generating || checkingPayment ? undefined : onClose}>{content}</ModalDialog>;
}
