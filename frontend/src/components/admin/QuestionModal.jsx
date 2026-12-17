import React, { useState, useEffect, useId, useRef } from 'react';
import { Camera, ImagePlus, X, Sparkles, CheckCircle2, AlertCircle, Save, Loader2, BookOpen, Mic, Square } from 'lucide-react';
import { getExamTrack } from '../../data/examTracks';
import { fetchAdminTopics, generateAdminExplanation, extractAdminQuestion, uploadAdminQuestionImage } from '../../utils/api';
import { useAdminPasswordConfirmation } from './AdminPasswordConfirmation';
import useQuestionDictation from './useQuestionDictation';
import ModalDialog from '../ModalDialog';

export default function QuestionModal({
  isOpen,
  onClose,
  initialQuestion = null,
  startWithPhoto = false,
  defaultExamId = 'gate_cs',
  defaultPyq = null,
  defaultSubjectId = '',
  defaultTopic = '',
  onSave
}) {
  const confirmAdminChange = useAdminPasswordConfirmation();
  const isEditing = Boolean(initialQuestion && initialQuestion.id);

  const examId = initialQuestion?.examId || defaultExamId;
  const exam = getExamTrack(examId);
  const isSsc = examId === 'ssc_chsl';
  const source = initialQuestion?.pyq || defaultPyq;
  const [isPyq, setIsPyq] = useState(Boolean(source));
  const [year, setYear] = useState(source?.year ?? '');
  const [paper, setPaper] = useState(source?.set ?? '');
  const [paperNumber, setPaperNumber] = useState(source?.number ?? '');
  const [topicGroups, setTopicGroups] = useState([]);
  const [topicsUnavailable, setTopicsUnavailable] = useState(false);
  const officialSubjects = exam.subjects.filter(subject => subject.id !== 'all');
  const subjectsList = [...officialSubjects, ...topicGroups.filter(group => group.id !== 'all' && !officialSubjects.some(subject => subject.id === group.id))];
  const firstSubject = defaultSubjectId || officialSubjects[0].id;
  const [subjectId, setSubjectId] = useState(firstSubject);
  const [topic, setTopic] = useState('');
  const [customTopic, setCustomTopic] = useState(false);
  const topicChoices = (topicGroups.find(group => group.id === subjectId)?.topics || []).map(item => item.name).sort((a, b) => a.localeCompare(b));
  const matchedTopic = topicChoices.findIndex(name => name.toLowerCase() === topic.trim().toLowerCase());
  const typingTopic = !topicChoices.length || customTopic || (Boolean(topic) && matchedTopic === -1);
  const [difficulty, setDifficulty] = useState('Hard');
  const [questionType, setQuestionType] = useState('MCQ'); // 'MCQ', 'MSQ', 'NAT'
  const [marks, setMarks] = useState(1);
  const [negativeMarks, setNegativeMarks] = useState(0.33);
  const [questionText, setQuestionText] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [optionD, setOptionD] = useState('');
  const [correctAnswer, setCorrectAnswer] = useState('A');
  const [specialKey, setSpecialKey] = useState('');
  const [msqAnswers, setMsqAnswers] = useState(['A']);
  const [natAnswer, setNatAnswer] = useState('');
  const [explanation, setExplanation] = useState('');
  const [saving, setSaving] = useState(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const errorNotice = useRef(null);
  useEffect(() => {
    if (errorMsg) errorNotice.current?.scrollIntoView({ block: 'nearest' });
  }, [errorMsg]);
  const [photo, setPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [savedImage, setSavedImage] = useState(initialQuestion?.imageUrl || null);
  const [keepImage, setKeepImage] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [draftNotice, setDraftNotice] = useState('');
  const [dictationLanguage, setDictationLanguage] = useState('en-IN');
  const questionFieldId = useId();
  const dictation = useQuestionDictation(isOpen, transcript => {
    setQuestionText(previous => previous + (previous && !/\s$/.test(previous) ? ' ' : '') + transcript);
  });
  const dictating = dictation.status !== 'idle';

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setTopicGroups([]);
    setTopicsUnavailable(false);
    fetchAdminTopics(null, examId).then(result => {
      if (active) setTopicGroups(result.groups || []);
    }).catch(() => { if (active) setTopicsUnavailable(true); });
    return () => { active = false; };
  }, [examId, isOpen]);

  useEffect(() => {
    if (!photo) { setPreviewUrl(''); return; }
    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    if (initialQuestion) {
      setSubjectId(initialQuestion.subjectId || firstSubject);
      setTopic(initialQuestion.topic || '');
      setDifficulty(initialQuestion.difficulty || 'Hard');
      
      const rawType = (
        initialQuestion.questionType ||
        (initialQuestion.correctAnswer?.includes(',')
          ? 'MSQ'
          : (!initialQuestion.options?.A && !initialQuestion.options?.B ? 'NAT' : 'MCQ'))
      ).toUpperCase();
      setQuestionType(rawType);

      setMarks(initialQuestion.marks !== undefined ? initialQuestion.marks : 1);
      setNegativeMarks(
        initialQuestion.negativeMarks !== undefined
          ? initialQuestion.negativeMarks
          : initialQuestion.negative_marks !== undefined
          ? initialQuestion.negative_marks
          : (rawType === 'NAT' || rawType === 'MSQ' ? 0 : 0.33)
      );

      setQuestionText(initialQuestion.pyq?.body ?? initialQuestion.question ?? initialQuestion.question_text ?? '');
      setOptionA(initialQuestion.options?.A || initialQuestion.option_a || '');
      setOptionB(initialQuestion.options?.B || initialQuestion.option_b || '');
      setOptionC(initialQuestion.options?.C || initialQuestion.option_c || '');
      setOptionD(initialQuestion.options?.D || initialQuestion.option_d || '');

      const initialAns = (initialQuestion.correctAnswer || initialQuestion.correct_answer || 'A').toString().trim();
      setSpecialKey(rawType !== 'NAT' && /^(?:MTA$|.*\sOR\s)/i.test(initialAns) ? initialAns : '');
      if (rawType === 'NAT') {
        setNatAnswer(initialAns);
      } else if (rawType === 'MSQ') {
        const parts = initialAns.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
        setMsqAnswers(parts.length > 0 ? parts : ['A']);
      } else {
        setCorrectAnswer(initialAns.toUpperCase() || 'A');
      }

      setExplanation(initialQuestion.explanation || '');
      setErrorMsg('');
    } else {
      setSubjectId(firstSubject);
      setTopic(defaultTopic);
      setDifficulty('Hard');
      setQuestionType('MCQ');
      setMarks(isSsc ? 2 : 1);
      setNegativeMarks(isSsc ? 0.5 : 0.33);
      setQuestionText('');
      setOptionA('');
      setOptionB('');
      setOptionC('');
      setOptionD('');
      setCorrectAnswer('A');
      setMsqAnswers(['A']);
      setNatAnswer('');
      setExplanation('');
      setErrorMsg('');
    }
    setPhoto(null);
    setSavedImage(initialQuestion?.imageUrl || null);
    setKeepImage(true);
    setDraftNotice('');
    setCustomTopic(false);
  }, [initialQuestion, isOpen, firstSubject, defaultTopic, isSsc]);

  function handleTypeSwitch(newType) {
    if (newType === questionType) return;
    setQuestionType(newType);
    if (newType === 'NAT' || newType === 'MSQ') {
      setNegativeMarks(0);
    } else {
      setNegativeMarks(isSsc ? 0.5 : Number(marks) === 2 ? 0.66 : 0.33);
    }
  }

  function toggleMsqOption(optKey) {
    setMsqAnswers((prev) => {
      if (prev.includes(optKey)) {
        if (prev.length === 1) return prev; // Keep at least one
        return prev.filter((k) => k !== optKey);
      } else {
        return [...prev, optKey].sort();
      }
    });
  }

  if (!isOpen) return null;

  function choosePhoto(event) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    setErrorMsg('');
    setDraftNotice('');
    if (selected.size > 8 * 1024 * 1024) {
      setErrorMsg('Choose an image smaller than 8 MB.');
      return;
    }
    setPhoto(selected);
    setKeepImage(true);
    event.target.value = '';
  }

  async function extractPhoto() {
    setExtracting(true);
    setErrorMsg('');
    setDraftNotice('');
    try {
      const { draft } = await extractAdminQuestion(photo);
      const choices = [draft.optionA, draft.optionB, draft.optionC, draft.optionD];
      const answer = draft.correctAnswer.trim();
      const inferredType = choices.some(Boolean) ? (answer.includes(',') ? 'MSQ' : 'MCQ') : (/^-?\d/.test(answer) ? 'NAT' : questionType);
      const type = ['MCQ', 'MSQ', 'NAT'].includes(draft.questionType.toUpperCase()) ? draft.questionType.toUpperCase() : inferredType;
      handleTypeSwitch(type);
      setQuestionText(draft.questionText);
      setOptionA(draft.optionA);
      setOptionB(draft.optionB);
      setOptionC(draft.optionC);
      setOptionD(draft.optionD);
      setCorrectAnswer(/^[A-D]$/i.test(answer) ? answer.toUpperCase() : '');
      setMsqAnswers(answer.toUpperCase().split(',').map(value => value.trim()).filter(value => /^[A-D]$/.test(value)));
      setNatAnswer(type === 'NAT' ? answer : '');
      setDraftNotice('Draft extracted. Review the question and confirm the answer before saving.');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setExtracting(false);
    }
  }

  async function handleAIGenerateExplanation() {
    if (!questionText.trim()) {
      setErrorMsg('Please enter the question statement first before generating an AI explanation.');
      return;
    }
    setIsGeneratingAI(true);
    setErrorMsg('');
    try {
      const selectedSubjectObj = subjectsList.find((s) => s.id === subjectId);
      const effectiveAnswer =
        questionType === 'NAT'
          ? natAnswer.trim()
          : questionType === 'MSQ'
          ? msqAnswers.join(',')
          : correctAnswer;

      const res = await generateAdminExplanation({
        questionText: questionText.trim(),
        options: questionType === 'NAT' ? {} : {
          A: optionA.trim(),
          B: optionB.trim(),
          C: optionC.trim(),
          D: optionD.trim()
        },
        correctAnswer: effectiveAnswer,
        subject: selectedSubjectObj?.name || subjectId,
        topic: topic.trim() || selectedSubjectObj?.name,
        questionType
      });
      if (res.explanation) {
        setExplanation(res.explanation);
      }
    } catch (err) {
      setErrorMsg('Failed to generate AI explanation: ' + err.message);
    } finally {
      setIsGeneratingAI(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (dictating || extracting || isGeneratingAI || saving) return;
    setErrorMsg('');

    if (!questionText.trim()) {
      setErrorMsg('Question text is required.');
      return;
    }

    if (questionType === 'NAT') {
      if (!natAnswer.trim()) {
        setErrorMsg('Numerical answer value is required for NAT questions.');
        return;
      }
    } else {
      if (!optionA.trim() || !optionB.trim() || !optionC.trim() || !optionD.trim()) {
        setErrorMsg('All 4 multiple-choice options (A, B, C, D) are required.');
        return;
      }
      if (questionType === 'MSQ' && msqAnswers.length === 0 && !specialKey.trim()) {
        setErrorMsg('At least one correct option must be selected for MSQ.');
        return;
      }
    }

    if (isPyq && (!paper.trim() || !paperNumber || !year)) {
      setErrorMsg('Enter the PYQ year, set and question number.');
      return;
    }
    if (questionType === 'MCQ' && !correctAnswer && !specialKey.trim()) {
      setErrorMsg('Choose the correct answer before saving.');
      return;
    }

    setSaving(true);
    try {
      const selectedSubjectObj = subjectsList.find((s) => s.id === subjectId);
      const finalAns =
        questionType === 'NAT'
          ? natAnswer.trim()
          : specialKey.trim() ? specialKey.trim().toUpperCase()
          : questionType === 'MSQ'
          ? [...msqAnswers].sort().join(',')
          : correctAnswer.toUpperCase();

      const payload = {
        examId,
        subjectId,
        subjectName: selectedSubjectObj?.name || subjectId,
        topic: topic.trim() || selectedSubjectObj?.name || 'General',
        difficulty,
        questionType,
        marks: Number(marks) || 1,
        negativeMarks: Number(negativeMarks) >= 0 ? Number(negativeMarks) : 0,
        questionText: questionText.trim(),
        pyq: isPyq ? { year, set: paper.trim(), number: paperNumber } : source ? null : undefined,
        optionA: questionType === 'NAT' ? '' : optionA.trim(),
        optionB: questionType === 'NAT' ? '' : optionB.trim(),
        optionC: questionType === 'NAT' ? '' : optionC.trim(),
        optionD: questionType === 'NAT' ? '' : optionD.trim(),
        correctAnswer: finalAns,
        explanation: explanation.trim()
      };

      let imageUrl = keepImage ? savedImage : null;
      let photoToUpload = keepImage ? photo : null;
      await confirmAdminChange(initialQuestion ? 'Save changes to this question?' : 'Add this question to the bank?', async password => {
        if (photoToUpload) {
          imageUrl = (await uploadAdminQuestionImage(photoToUpload, password)).imageUrl;
          photoToUpload = null;
          setSavedImage(imageUrl);
          setPhoto(null);
        }
        return onSave({ ...payload, imageUrl }, initialQuestion?.id, password);
      });
      onClose();
    } catch (err) {
      if (err.name !== 'AbortError') setErrorMsg(err.message || 'Failed to save question.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog labelledBy="question-editor-title" onClose={saving ? undefined : onClose} className="max-w-3xl">
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col bg-white text-slate-100">
        {/* Modal Header */}
        <div className="shrink-0 p-3 sm:p-5 border-b border-[#E6DFD3] flex items-center justify-between gap-2 bg-[#FAF7F2]">
          <div className="flex items-center gap-3">
            <div className="shrink-0 w-9 h-9 rounded-xl bg-[#173F3D] text-white flex items-center justify-center shadow-xs">
              <BookOpen className="w-5 h-5 text-[#FAF7F2]" />
            </div>
            <div>
              <h3 id="question-editor-title" className="text-sm font-bold text-[#1C1917]">
                {isEditing ? 'Edit question' : 'Add question'}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5 [overflow-wrap:anywhere]">
                {exam.name} question bank
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close question editor"
            className="p-1.5 text-[#78716C] hover:text-[#1C1917] hover:bg-[#E6DFD3]/40 rounded-xl transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body / Form */}
        <form onSubmit={handleSubmit} className="min-h-0 overflow-y-auto p-3 sm:p-6 space-y-5 [overflow-wrap:anywhere]">
          <fieldset disabled={extracting || isGeneratingAI || saving} className="min-w-0 space-y-5">
          <section aria-label="Question image" className="space-y-3 rounded-xl border border-sand-300 bg-cream-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-100">Question image</h4>
                <p className="text-xs text-slate-300">Attach a diagram or extract a text draft from a photo. PNG, JPEG, or WebP up to 8 MB.</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-teal-800 focus-within:ring-2 focus-within:ring-teal-800">
                <ImagePlus className="h-4 w-4" /> Choose image
                <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onChange={choosePhoto} autoFocus={startWithPhoto} />
              </label>
              <label className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-teal-800 focus-within:ring-2 focus-within:ring-teal-800">
                <Camera className="h-4 w-4" /> Take photo
                <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" capture="environment" onChange={choosePhoto} />
              </label>
              <button type="button" disabled={!photo || extracting || saving || dictating} onClick={extractPhoto} className="min-h-9 rounded-lg bg-teal-800 px-3 text-xs font-semibold text-white disabled:opacity-50">
                {extracting ? 'Extracting…' : 'Extract text with Gemini'}
              </button>
            </div>
            {(previewUrl || savedImage) && (
              <>
                <img src={previewUrl || savedImage} alt="Question image preview" className="max-h-40 max-w-full rounded-lg border border-sand-300 bg-white object-contain" />
                <label className="flex w-fit items-center gap-2 text-xs text-slate-200">
                  <input type="checkbox" checked={keepImage} onChange={event => setKeepImage(event.target.checked)} className="accent-teal-800" />
                  Keep this image on the saved question
                </label>
              </>
            )}
            {draftNotice && <p role="status" className="text-xs font-semibold text-teal-900">{draftNotice}</p>}
          </section>
          {errorMsg && (
            <div role="alert" ref={errorNotice} className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Question Type: MCQ, MSQ, NAT */}
          <div className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] space-y-2">
            <div className="flex flex-wrap gap-1 items-center justify-between">
              <label className="text-xs font-bold text-[#1C1917]">
                Question Type & Exam Format
              </label>
              <span className="text-[10px] text-[#78716C]">
                {questionType === 'MCQ'
                  ? 'Single Choice • Standard Negative Marking'
                  : questionType === 'MSQ'
                  ? 'Multiple Select • 1 or More Correct • 0 Negative Marking'
                  : 'Numerical Answer • Keypad Input • 0 Negative Marking'}
              </span>
            </div>
            <div role="group" aria-label="Question type" className="grid grid-cols-3 gap-2">
              {[
                { type: 'MCQ', title: 'MCQ', desc: 'Single Choice' },
                { type: 'MSQ', title: 'MSQ', desc: 'Multiple Select' },
                { type: 'NAT', title: 'NAT', desc: 'Numerical Answer' }
              ].map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleTypeSwitch(item.type)}
                  aria-pressed={questionType === item.type}
                  className={`py-2 px-1 sm:px-3 rounded-xl transition-all cursor-pointer border text-center flex flex-col items-center justify-center gap-0.5 ${
                    questionType === item.type
                      ? 'bg-[#173F3D] border-[#173F3D] text-white shadow-2xs'
                      : 'bg-white border-[#E6DFD3] text-[#78716C] hover:text-[#1C1917]'
                  }`}
                >
                  <span className="text-xs font-bold">{item.title}</span>
                  <span className={`text-[10px] ${questionType === item.type ? 'text-[#FAF7F2]/80' : 'text-[#78716C]'}`}>
                    {item.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Row 1: Exam & Subject Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-[#1C1917] mb-1.5 block">
                Target Exam Track
              </label>
              <p className="rounded-xl border border-sand-300 bg-cream-50 px-3.5 py-2.5 text-xs font-semibold">{exam.name}</p>
            </div>

            <div>
              <label htmlFor={questionFieldId + '-subject'} className="text-xs font-bold text-[#1C1917] mb-1.5 block">
                Subject
              </label>
              <select id={questionFieldId + '-subject'} aria-label="Question subject"
                value={subjectId}
                onChange={event => { setSubjectId(event.target.value); setTopic(''); setCustomTopic(false); }}
                className="w-full bg-[#FAF7F2] border border-[#E6DFD3] rounded-xl px-3.5 py-2.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#173F3D]"
              >
                {subjectsList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-sand-300 bg-cream-50 p-3 text-xs">
            <label className="inline-flex items-center gap-2 font-bold text-teal-900">
              <input type="checkbox" className="h-4 w-4 accent-teal-800" checked={isPyq}
                onChange={event => setIsPyq(event.target.checked)} />
              Previous-year question (PYQ)
            </label>
            {isPyq && <>
              <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_2fr_1fr]">
                <label className="font-semibold">Year
                  <input className="mt-1 block min-h-10 w-full rounded-lg border border-sand-300 bg-white px-2"
                    type="number" min="1900" max="2099" required placeholder="2026" value={year} onChange={event => setYear(event.target.value)} />
                </label>
                <label className="font-semibold">{isSsc ? 'Exam date / shift' : 'Paper / set'}
                  <input className="mt-1 block min-h-10 w-full rounded-lg border border-sand-300 bg-white px-2"
                    list={questionFieldId + '-sets'} maxLength={50} placeholder={isSsc ? '15 July, Shift 1' : 'CS1 or CS2'}
                    required value={paper} onChange={event => setPaper(event.target.value)} />
                  <datalist id={questionFieldId + '-sets'}>
                    {(isSsc ? ['Shift 1', 'Shift 2', 'Shift 3', 'Shift 4'] : ['CS1', 'CS2']).map(set => <option key={set} value={set} />)}
                  </datalist>
                </label>
                <label className="font-semibold">Question no.
                  <input className="mt-1 block min-h-10 w-full rounded-lg border border-sand-300 bg-white px-2"
                    type="number" min="1" max="100" required value={paperNumber} onChange={event => setPaperNumber(event.target.value)} />
                </label>
              </div>
              <p className="mt-2 text-slate-300">Use the original question number. This question will appear in the shared bank and its PYQ set.</p>
            </>}
          </div>

          {/* Row 2: Topic & Difficulty */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={questionFieldId + (topicChoices.length ? '-saved-topic' : '-topic')} className="text-xs font-bold text-[#1C1917] mb-1.5 block">Specific Topic</label>
              {topicsUnavailable && <p role="status" className="text-xs text-slate-300">Saved topics could not load. Type a topic below.</p>}
              {topicChoices.length > 0 && (
                <select id={questionFieldId + '-saved-topic'} value={typingTopic ? 'custom' : matchedTopic < 0 ? '' : String(matchedTopic)}
                  onChange={event => {
                    const value = event.target.value;
                    setCustomTopic(value === 'custom');
                    setTopic(value === '' || value === 'custom' ? '' : topicChoices[Number(value)]);
                  }}
                  className="w-full bg-[#FAF7F2] border border-[#E6DFD3] rounded-xl px-3.5 py-2.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#173F3D]">
                  <option value="">Choose a saved topic</option>
                  {topicChoices.map((name, index) => <option value={index} key={name}>{name}</option>)}
                  <option value="custom">Type a new topic</option>
                </select>
              )}
              {typingTopic && <input id={questionFieldId + '-topic'} aria-label={topicChoices.length ? 'New topic name' : undefined} maxLength={150}
                type="text"
                placeholder="e.g. Multi-level Paging, Graph Theory, B-Trees"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="mt-1 w-full bg-[#FAF7F2] border border-[#E6DFD3] rounded-xl px-3.5 py-2.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#173F3D]"
              />}
            </div>

            <div>
              <label className="text-xs font-bold text-[#1C1917] mb-1.5 block">
                Difficulty Level
              </label>
              <div role="group" aria-label="Difficulty level" className="grid grid-cols-3 gap-2">
                {['Easy', 'Medium', 'Hard'].map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setDifficulty(diff)}
                    aria-pressed={difficulty === diff}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      difficulty === diff
                        ? 'bg-[#173F3D] border-[#173F3D] text-white shadow-2xs'
                        : 'bg-[#FAF7F2] border-[#E6DFD3] text-[#78716C] hover:text-[#1C1917]'
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 3: Question Marks & Negative Marking Scheme */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3]">
            {/* Positive Marks */}
            <div>
              <label className="text-xs font-bold text-[#1C1917] mb-1.5 flex items-center justify-between">
                <span>Awarded Marks (+Score)</span>
                <span className="text-[10px] text-[#78716C]">Score for correct response</span>
              </label>
              <div role="group" aria-label="Awarded marks" className="grid grid-cols-2 gap-2">
                {[1, 2].map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={Number(marks) === m}
                    onClick={() => {
                      setMarks(m);
                      if (m === 1 && (Number(negativeMarks) === 0.66 || negativeMarks === '0.66')) {
                        setNegativeMarks(0.33);
                      } else if (m === 2 && (Number(negativeMarks) === 0.33 || negativeMarks === '0.33')) {
                        setNegativeMarks(0.66);
                      }
                    }}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border flex items-center justify-center gap-1.5 ${
                      Number(marks) === m
                        ? 'bg-[#173F3D] border-[#173F3D] text-white shadow-2xs'
                        : 'bg-white border-[#E6DFD3] text-[#78716C] hover:text-[#1C1917]'
                    }`}
                  >
                    <span>+{m} Mark{m > 1 ? 's' : ''}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Negative Marking Deduction */}
            <div>
              <label className="text-xs font-bold text-[#1C1917] mb-1.5 flex items-center justify-between">
                <span>Negative Marking Penalty</span>
                <span className="text-[10px] text-rose-600 font-semibold">Deduction on wrong choice</span>
              </label>
              <div role="group" aria-label="Negative marking penalty" className="flex flex-wrap items-center gap-2">
                <div className="grid grid-cols-3 gap-1.5 flex-1 basis-44">
                  {[
                    { label: '-0.33 (1/3)', val: 0.33 },
                    { label: '-0.66 (2/3)', val: 0.66 },
                    { label: '0 (None)', val: 0 }
                  ].map(({ label, val }) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setNegativeMarks(val)}
                      aria-pressed={Number(negativeMarks) === val}
                      className={`py-2 px-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer border text-center ${
                        Number(negativeMarks) === val
                          ? 'bg-rose-50 border-rose-300 text-rose-700 shadow-2xs font-extrabold'
                          : 'bg-white border-[#E6DFD3] text-[#78716C] hover:text-[#1C1917]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="w-20 shrink-0">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="2"
                    placeholder="Penalty"
                    aria-label="Exact negative mark penalty"
                    value={negativeMarks}
                    onChange={(e) => setNegativeMarks(e.target.value)}
                    className="w-full bg-white border border-[#E6DFD3] rounded-xl px-2.5 py-2 text-xs text-[#1C1917] font-mono font-bold text-center focus:outline-none focus:border-[#173F3D]"
                    title="Exact negative mark penalty (e.g. 0.33, 0.66, 0)"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Question Text */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor={questionFieldId} className="text-sm font-bold text-[#1C1917]">Question Statement</label>
              {dictation.supported && <div className="flex flex-wrap items-center gap-2">
                <select aria-label="Dictation language" value={dictationLanguage} disabled={dictating || saving}
                  onChange={event => setDictationLanguage(event.target.value)}
                  className="min-h-9 rounded-lg border border-sand-300 bg-white px-2 text-xs text-teal-900 disabled:opacity-60">
                  <option value="en-IN">English (India)</option>
                  <option value="hi-IN">Hindi</option>
                </select>
                <button type="button" disabled={saving || extracting || isGeneratingAI || dictation.status === 'stopping'}
                  aria-describedby={questionFieldId + '-dictation-help'}
                  onClick={dictating ? dictation.stop : () => dictation.start(dictationLanguage)}
                  className={'inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold disabled:opacity-60 ' +
                    (dictating ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100')}>
                  {dictating ? <Square size={14} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
                  {dictation.status === 'stopping' ? 'Finishing…' : dictation.status === 'starting' ? 'Cancel dictation' : dictating ? 'Stop dictation' : 'Dictate question'}
                </button>
              </div>}
            </div>
            {initialQuestion?.questionCode && <p className="break-all font-mono text-xs text-teal-900">Question ID {initialQuestion.questionCode}</p>}
            <p id={questionFieldId + '-dictation-help'} className="text-xs text-slate-300">
              {dictation.supported ? 'Dictation adds text at the end of your question. Your browser may send audio to its speech service.'
                : 'In-app dictation is unavailable in this browser. Type here or use your keyboard’s dictation.'}
            </p>
            <textarea
              id={questionFieldId}
              rows={4}
              placeholder="Enter complete technical question, numerical problem, or conceptual query..."
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              className="w-full bg-[#FAF7F2] border border-[#E6DFD3] rounded-xl p-3.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#173F3D] leading-relaxed font-sans"
              required
            />
            {dictation.error && <p role="alert" className="text-xs font-semibold text-rose-800">{dictation.error}</p>}
            <p role="status" className={dictating ? 'text-xs font-semibold text-teal-900' : 'sr-only'}>
              {dictation.status === 'starting' ? 'Waiting for microphone access…' : dictation.status === 'listening' ? 'Listening… Speak your question, then stop dictation.'
                : dictation.status === 'stopping' ? 'Finishing dictation…' : ''}
            </p>
            {dictation.interim && <p className="break-words text-xs text-slate-300">{dictation.interim}</p>}
          </div>

          {/* Options / Answer Input based on Question Type */}
          {questionType === 'NAT' ? (
            /* Numerical Answer Input for NAT */
            <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E6DFD3] space-y-2">
              <label htmlFor={questionFieldId + '-nat'} className="text-xs font-bold text-[#1C1917] flex flex-wrap gap-1 items-center justify-between">
                <span>Numerical Correct Answer Key (NAT)</span>
                <span className="text-[10px] text-emerald-700 font-semibold">Candidates input via on-screen keypad</span>
              </label>
              <input
                id={questionFieldId + '-nat'}
                type="text"
                placeholder="e.g. 42 or 3.14 or -0.5"
                value={natAnswer}
                onChange={(e) => setNatAnswer(e.target.value)}
                className="w-full bg-white border border-[#E6DFD3] rounded-xl px-4 py-2.5 text-sm font-mono font-bold text-[#173F3D] focus:outline-none focus:border-[#173F3D]"
                required
              />
              <p className="text-[11px] text-[#78716C] leading-relaxed">
                Enter a number, a range like 2.1 to 2.3, or alternatives like 2 OR 4.
              </p>
            </div>
          ) : (
            /* Multiple Choice Options A, B, C, D (MCQ single select or MSQ multi select) */
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <label className="text-xs font-bold text-[#1C1917]">
                  {questionType === 'MSQ'
                    ? 'Select all correct answers'
                    : 'Multiple Choice Options (Select 1 correct option)'}
                </label>
                <span className="text-[11px] text-[#78716C]">
                  {questionType === 'MSQ'
                    ? `${msqAnswers.length} option(s) marked correct (${msqAnswers.join(', ')})`
                    : correctAnswer ? `Option ${correctAnswer} is marked correct` : 'Select the correct answer'}
                </span>
              </div>

              {(isPyq || specialKey) && <label className="block text-xs font-semibold">
                Alternative answer key (optional)
                <input type="text" className="mt-1 block min-h-10 w-full rounded-lg border border-sand-300 bg-white px-2"
                  placeholder="C OR D, A,C,D OR C,D, or MTA for marks to all" value={specialKey}
                  onChange={event => setSpecialKey(event.target.value)} />
                <span className="block mt-1">Overrides the selected options. Clear this field to use the choices below.</span>
              </label>}
              <div role="group" aria-label="Answer choices" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { key: 'A', value: optionA, setter: setOptionA },
                  { key: 'B', value: optionB, setter: setOptionB },
                  { key: 'C', value: optionC, setter: setOptionC },
                  { key: 'D', value: optionD, setter: setOptionD }
                ].map(({ key, value, setter }) => {
                  const isCorrect = questionType === 'MSQ' ? msqAnswers.includes(key) : correctAnswer === key;
                  return (
                    <div
                      key={key}
                      className={`min-w-0 px-2 py-1 rounded-xl border flex items-center gap-2 ${
                        isCorrect
                          ? 'bg-[#E5ECEB] border-[#173F3D] text-[#173F3D] shadow-2xs'
                          : 'bg-[#FAF7F2] border-[#E6DFD3] hover:border-[#DCD2C0]'
                      }`}
                    >
                      <label className="flex min-h-10 cursor-pointer items-center gap-2 px-1 text-sm font-bold">
                        <input
                          type={questionType === 'MSQ' ? 'checkbox' : 'radio'}
                          name="correct-answer"
                          disabled={Boolean(specialKey.trim())}
                          checked={isCorrect}
                          aria-label={`Mark option ${key} correct`}
                          value={key}
                          onChange={() => questionType === 'MSQ' ? toggleMsqOption(key) : setCorrectAnswer(key)}
                          className="h-4 w-4 accent-teal-800"
                        />
                        {key}
                      </label>
                      <input
                        type="text"
                        aria-label={`Option ${key} text`}
                        placeholder={`Option ${key} text...`}
                        value={value}
                        onChange={(e) => setter(e.target.value)}
                        className="min-h-10 min-w-0 flex-1 rounded bg-transparent px-1 text-xs text-[#1C1917] focus-visible:outline-teal-800 font-medium"
                        required={questionType !== 'NAT'}
                      />
                      {isCorrect && (
                        <span aria-hidden="true" className="text-[10px] font-bold text-[#173F3D] shrink-0 flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4 text-[#173F3D]" />
                          <span className="hidden md:inline">Correct</span>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Explanation & Solution */}
          <div>
            <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2">
              <label htmlFor={questionFieldId + '-solution'} className="text-xs font-bold text-[#1C1917] block">
                Detailed solution {isEditing && !initialQuestion.explanation && '(optional)'}
              </label>
              <button
                type="button"
                onClick={handleAIGenerateExplanation}
                disabled={isGeneratingAI || dictating || !questionText.trim()}
                className="px-2.5 py-1 bg-[#173F3D] hover:bg-[#102B2A] text-white disabled:opacity-40 rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                title="Generate concise 5-10 line step-by-step solution using Gemini AI"
              >
                {isGeneratingAI ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin text-amber-300" />
                    <span>AI Generating (5-10 lines)...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    <span>✨ AI Generate (5-10 lines max)</span>
                  </>
                )}
              </button>
            </div>
            <textarea
              id={questionFieldId + '-solution'}
              rows={4}
              placeholder="Enter solution derivation (or click '✨ AI Generate (5-10 lines max)' for a concise 5 to 10 line explanation)..."
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="w-full bg-[#FAF7F2] border border-[#E6DFD3] rounded-xl p-3.5 text-xs text-[#1C1917] focus:outline-none focus:border-[#173F3D] leading-relaxed font-sans"
              required={!isEditing || Boolean(initialQuestion.explanation)}
            />
          </div>

          </fieldset>
          {/* Modal Footer */}
          <div className="pt-3 border-t border-[#E6DFD3] flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 bg-[#FAF7F2] hover:bg-[#F2EAE0] text-[#1C1917] border border-[#E6DFD3] rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || extracting || isGeneratingAI || dictating}
              className="px-5 py-2.5 bg-[#173F3D] hover:bg-[#102B2A] disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer transition-all"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving to Exam Prep DB...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isEditing ? 'Update Question' : 'Save Question to Bank'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
