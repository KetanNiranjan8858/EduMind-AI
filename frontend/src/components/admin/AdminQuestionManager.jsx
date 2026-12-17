import React, { useEffect, useRef, useState } from 'react';
import { Camera, ChevronDown, ChevronLeft, ChevronRight, FolderOpen, Image, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { addAdminTopic, bulkDeleteAdminQuestions, createAdminQuestion, deleteAdminQuestion, fetchAdminQuestions, fetchAdminTopics, saveQuestionImportance, updateAdminQuestion } from '../../utils/api';
import { getExamTrack } from '../../data/examTracks';
import QuestionModal from './QuestionModal';
import AdminPyqPapers from './AdminPyqPapers';
import BulkUploadModal from './BulkUploadModal';
import QuestionImage from '../QuestionImage';
import { useAdminPasswordConfirmation } from './AdminPasswordConfirmation';

const pageSize = 35;
const field = 'min-h-9 min-w-0 rounded-lg border border-sand-300 bg-white px-2.5 text-sm text-slate-200 focus-visible:outline-teal-800';
const action = 'inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-teal-800 hover:bg-cream-50 disabled:opacity-45';
const columns = 'grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 sm:grid-cols-[1.75rem_minmax(0,1fr)_6.5rem_6rem_auto] xl:grid-cols-[1.75rem_minmax(0,1fr)_9rem_6.5rem_6rem_auto]';
const filters = { subjectId: '', topic: '', difficulty: '', questionType: '', negativeMarking: '', pyqYear: '', pyqSet: '' };

function AddTopicForm({ examId, subject, onSaved }) {
  const confirm = useAdminPasswordConfirmation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    const topic = name.trim();
    if (!topic || saving) return;
    setError('');
    setSaving(true);
    try {
      const { created } = await confirm(`Add “${topic}” to ${subject.name}?`, password => addAdminTopic(examId, subject.id, topic, password));
      setOpen(false);
      setName('');
      onSaved(created ? 'Topic added.' : 'This topic is already saved.');
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return open ? (
    <form onSubmit={save} className="space-y-2 px-1 py-2">
      <label className="block text-xs font-semibold text-teal-900">Topic name
        <input className={field + ' mt-1 block w-full'} autoFocus value={name} required maxLength={150}
          disabled={saving} onChange={event => setName(event.target.value)} />
      </label>
      {error && <p role="alert" className="text-xs text-rose-800">{error}</p>}
      <div className="flex flex-wrap gap-1">
        <button type="submit" className={action} disabled={saving || !name.trim()}>Save topic</button>
        <button type="button" className={action} disabled={saving} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  ) : (
    <button type="button" className={action + ' my-2'} onClick={() => { setOpen(true); setError(''); }}>
      <Plus size={14} aria-hidden="true" /> Add topic
    </button>
  );
}

function QuestionCategories({ examId, subjects, activeSubject, activeTopic, total, loading, error, onRetry, onSelect, onTopicSaved }) {
  const [open, setOpen] = useState(false);
  const mobileToggle = useRef(null);
  const current = subjects.find(subject => subject.id === activeSubject);
  const row = 'flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm leading-snug hover:bg-cream-50 focus-visible:outline-teal-800';
  const active = ' bg-teal-50 font-semibold text-teal-900 ring-1 ring-inset ring-teal-200';
  const count = 'shrink-0 rounded-md bg-cream-100 px-1.5 py-0.5 text-xs font-medium tabular-nums text-slate-300';

  function selectAndClose(subjectId, topic) {
    onSelect(subjectId, topic);
    if (open) {
      setOpen(false);
      mobileToggle.current?.focus();
    }
  }

  return (
    <aside aria-label="Question categories" className="min-w-0 self-start rounded-2xl border border-sand-300 bg-white shadow-sm lg:sticky lg:top-2">
      <button type="button" ref={mobileToggle} aria-expanded={open} aria-controls="admin-question-categories" onClick={() => setOpen(value => !value)}
        className="flex min-h-12 w-full items-center gap-2 px-3 text-left text-sm font-bold text-teal-900 lg:hidden">
        <FolderOpen size={17} aria-hidden="true" className="shrink-0" />
        <span className="min-w-0 flex-1 break-words">{activeTopic || current?.name || 'Browse subjects and topics'}</span>
        <ChevronDown size={16} aria-hidden="true" className={open ? 'rotate-180' : ''} />
      </button>
      <div className="hidden items-center gap-2 border-b border-sand-300 px-3 py-3 text-sm font-bold text-teal-900 lg:flex">
        <FolderOpen size={17} aria-hidden="true" /> Subjects &amp; topics
      </div>
      <nav id="admin-question-categories" aria-label="Browse question bank" className={(open ? 'block' : 'hidden') + ' max-h-[52dvh] overflow-y-auto p-2 lg:block lg:max-h-[calc(100dvh-10rem)]'}>
        <button type="button" className={row + (!activeSubject ? active : '')} aria-pressed={!activeSubject}
          onClick={() => selectAndClose('', '')}>
          <span className="flex-1">All questions</span>{total !== null && <span className={count}>{total}</span>}
        </button>
        {loading && <p role="status" className="px-2.5 py-2 text-xs text-slate-300">Loading categories…</p>}
        {error && <p role="alert" className="px-2.5 py-2 text-xs text-rose-800">{error} <button type="button" className="font-semibold underline" onClick={onRetry}>Retry</button></p>}
        <ul className="mt-1 space-y-1">
          {subjects.map(subject => {
            const selected = subject.id === activeSubject;
            const topicsId = 'admin-topics-' + encodeURIComponent(subject.id);
            return (
              <li key={subject.id}>
                <button type="button" className={row + (selected && !activeTopic ? active : '')} aria-pressed={selected && !activeTopic}
                  aria-expanded={selected} aria-controls={topicsId} onClick={() => onSelect(subject.id, '')}>
                  <ChevronRight size={14} aria-hidden="true" className={'shrink-0 text-teal-800 ' + (selected ? 'rotate-90' : '')} />
                  {subject.code && <span className="shrink-0 font-mono text-xs font-semibold text-teal-800" title="Subject code">{subject.code}</span>}
                  <span className="min-w-0 flex-1 break-words">{subject.name}</span>
                  {subject.count !== null && <span className={count}>{subject.count}</span>}
                </button>
                <div id={topicsId} hidden={!selected} className="ml-4 mt-1 border-l border-sand-300 pl-2">
                  {subject.topics.length ? (
                    <ul className="space-y-1">
                      {subject.topics.map(topic => (
                        <li key={topic.name}>
                          <button type="button" className={row + (topic.name === activeTopic ? active : '')} aria-pressed={topic.name === activeTopic}
                            onClick={() => selectAndClose(subject.id, topic.name)}>
                            <span className="min-w-0 flex-1 break-words">{topic.name}</span><span className={count}>{topic.count}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : !loading && !error && <p className="px-2.5 py-2 text-xs text-slate-300">No topics in this subject yet.</p>}
                  {selected && <AddTopicForm examId={examId} subject={subject} onSaved={onTopicSaved} />}
                </div>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}

export default function AdminQuestionManager({ examId = 'gate_cs', pyqsOnly = false }) {
  const source = pyqsOnly ? 'pyq' : '';
  const confirmAdminChange = useAdminPasswordConfirmation();
  const [search, setSearch] = useState('');
  const [selection, setSelection] = useState(filters);
  const [page, setPage] = useState(1);
  const [questions, setQuestions] = useState([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState(null);
  const [categoryError, setCategoryError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editor, setEditor] = useState(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleting, setDeleting] = useState(false);
  const [marking, setMarking] = useState(false);

  async function markImportant(question, important) {
    setMarking(true);
    setError('');
    try {
      await confirmAdminChange(important ? 'Mark this question as important?' : 'Remove the important label?',
        password => saveQuestionImportance(examId, question.id, important, password));
      setQuestions(previous => previous.map(item => item.id === question.id ? { ...item, important } : item));
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally { setMarking(false); }
  }

  useEffect(() => {
    let active = true;
    setCategoryError('');
    fetchAdminTopics(null, examId, source).then(result => {
      if (active) setCategories(result);
    }).catch(err => { if (active) setCategoryError(err.message); });
    return () => { active = false; };
  }, [examId, source, refresh]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const timer = setTimeout(() => {
      fetchAdminQuestions({ examId, source, ...selection, search: search.trim(), page, limit: pageSize }).then(result => {
        if (!active) return;
        const rows = result.questions || [];
        const count = result.total || 0;
        setQuestions(rows);
        setTotal(count);
        setSelectedIds(ids => ids.filter(id => rows.some(question => question.id === id)));
        setPage(value => Math.min(value, Math.max(1, Math.ceil(count / pageSize))));
      }).catch(err => {
        if (!active) return;
        setQuestions([]);
        setSelectedIds([]);
        setTotal(0);
        setError(err.message || 'Could not load the question bank.');
      }).finally(() => {
        if (active) setLoading(false);
      });
    }, search.trim() ? 220 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [examId, source, search, selection, page, refresh]);

  function updateFilter(key, value) {
    setSelectedIds([]);
    setSelection(previous => ({ ...previous, [key]: value, ...(key === 'pyqYear' ? { pyqSet: '' } : {}) }));
    setPage(1);
  }

  function selectCategory(subjectId, topic) {
    if (subjectId === selection.subjectId && topic === selection.topic && page === 1) return;
    setSelectedIds([]);
    setPreview(null);
    setLoading(true);
    setQuestions([]);
    setSelection(previous => ({ ...previous, subjectId, topic }));
    setPage(1);
  }

  function reset() {
    setSelectedIds([]);
    setSelection(filters);
    setSearch('');
    setPage(1);
  }

  function reload(message = '') {
    setNotice(message);
    setRefresh(value => value + 1);
  }

  function selectPaper(paper, saved) {
    reset();
    setSelection({ ...filters, pyqYear: String(paper.year), pyqSet: paper.set });
    if (saved) reload('Paper settings saved. Add or edit questions in this set below.');
  }

  async function saveQuestion(payload, id, password) {
    if (id) {
      await updateAdminQuestion(id, payload, password);
      if (pyqsOnly && (selection.pyqYear || selection.pyqSet)) {
        setSelection(previous => ({ ...previous, pyqYear: String(payload.pyq?.year || ''), pyqSet: payload.pyq?.set || '' }));
        setPage(1);
      }
    } else {
      await createAdminQuestion(payload, password);
      setSelectedIds([]);
      if (pyqsOnly && payload.pyq) selectPaper(payload.pyq);
      else setSelection({ ...filters, subjectId: selection.subjectId ? payload.subjectId : '', topic: selection.topic ? payload.topic : '' });
      setSearch('');
      setPage(1);
    }
    reload(pyqsOnly && payload.pyq === null ? 'Saved as a regular question in the Question Bank.' : id ? 'Question updated.' : 'Question added.');
  }

  async function removeQuestions(ids, bulk = false) {
    const prompt = ids.length === 1 ? 'Delete this question from the question bank?' : `Delete ${ids.length} selected questions from the question bank?`;
    setDeleting(true);
    setNotice('');
    setError('');
    try {
      const { deletedCount = 1 } = await confirmAdminChange(prompt, password => bulk
        ? bulkDeleteAdminQuestions(examId, ids, password)
        : deleteAdminQuestion(ids[0], password));
      setSelectedIds(previous => previous.filter(id => !ids.includes(id)));
      setPreview(previous => ids.includes(previous) ? null : previous);
      setQuestions(previous => previous.filter(question => !ids.includes(question.id)));
      setTotal(previous => Math.max(0, previous - deletedCount));
      reload(deletedCount ? `${deletedCount} ${deletedCount === 1 ? 'question' : 'questions'} deleted.` : 'The selected questions had already been removed.');
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  const groups = categories?.groups || [];
  const papers = [...(categories?.pyqPapers || [])];
  if (selection.pyqYear) papers.push({ year: Number(selection.pyqYear), set: selection.pyqSet });
  const years = [...new Set(papers.map(item => item.year).filter(Boolean))].sort((a, b) => b - a);
  const sets = [...new Set(papers.filter(item => !selection.pyqYear || String(item.year) === selection.pyqYear)
    .map(item => item.set).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const categoryBySubject = new Map(groups.map(subject => [subject.id, subject]));
  const subjects = getExamTrack(examId).subjects.filter(subject => subject.id !== 'all').map(subject => {
    const category = categoryBySubject.get(subject.id);
    categoryBySubject.delete(subject.id);
    return { ...subject, code: categories?.subjectCodes?.[subject.id], count: category?.count ?? (categories ? 0 : null), topics: category?.topics || [] };
  });
  const browseSubjects = [...subjects, ...categoryBySubject.values()].map(subject => ({
    ...subject, name: subject.name || subject.id,
    topics: [...subject.topics].sort((a, b) => a.name.localeCompare(b.name))
  }));
  const activeSubjectName = browseSubjects.find(subject => subject.id === selection.subjectId)?.name;
  const questionCount = categories ? groups.reduce((sum, subject) => sum + subject.count, 0) : null;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const hasFilters = Boolean(search || Object.values(selection).some(Boolean));

  function select(label, key, placeholder, entries) {
    return (
      <select aria-label={label} value={selection[key]} onChange={event => updateFilter(key, event.target.value)} className={field}>
        <option value="">{placeholder}</option>
        {entries.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    );
  }

  return (
    <section aria-labelledby="question-bank-title" className="grid items-start gap-3 p-3 sm:p-5 lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)]">
      <QuestionCategories examId={examId} subjects={browseSubjects} activeSubject={selection.subjectId} activeTopic={selection.topic} total={questionCount}
        loading={categories === null && !categoryError} error={categoryError} onRetry={() => reload()} onSelect={selectCategory} onTopicSaved={reload} />
      <div className="min-w-0 space-y-3">
        {pyqsOnly && <AdminPyqPapers examId={examId} revision={refresh} onSelect={selectPaper} onImported={reload} />}
        <div className="space-y-3 rounded-2xl border border-sand-300 bg-white p-3 shadow-sm lg:sticky lg:top-2 lg:z-10 [@media(max-height:700px)]:!static">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <h2 id="question-bank-title" className="text-xl font-bold tracking-tight text-teal-900">{pyqsOnly ? getExamTrack(examId).name + ' PYQs' : 'Question Bank'}</h2>
              <span role="status" className="text-xs text-slate-300">{loading ? 'Loading…' : error && !questions.length ? 'Unavailable' : `${total} ${total === 1 ? 'question' : 'questions'}`}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-teal-800 px-2.5 text-xs font-semibold text-white hover:bg-teal-900" onClick={() => setEditor({})}>
                <Plus className="h-4 w-4" /> {pyqsOnly ? 'Add PYQ' : 'Type question'}
              </button>
              <button type="button" className={action} onClick={() => setEditor({ photo: true })}>
                <Camera className="h-4 w-4" /> From image
              </button>
              <button type="button" className={action} onClick={() => setBulkOpen(true)}>
                <Upload className="h-4 w-4" /> Import JSON
              </button>
            </div>
          </div>
          {activeSubjectName && <p className="break-words text-sm font-semibold text-teal-900">{activeSubjectName}{selection.topic && ` / ${selection.topic}`}</p>}
          <div className="flex flex-wrap items-end gap-2">
            <label className="relative min-w-44 flex-1">
              <span className="sr-only">Search question bank</span>
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-300" />
              <input type="search" value={search} placeholder="Search by ID, question, or topic" className={field + ' w-full pl-8'} onChange={event => { setSelectedIds([]); setSearch(event.target.value); setPage(1); }} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {pyqsOnly && <>
              {select('PYQ year', 'pyqYear', 'All years', years.map(year => [year, year]))}
              {select('Paper or shift', 'pyqSet', examId === 'ssc_chsl' ? 'All shifts' : 'All papers', sets.map(set => [set, set]))}
            </>}
            {select('Filter by difficulty', 'difficulty', 'All levels', ['Easy', 'Medium', 'Hard'].map(item => [item, item]))}
            {select('Filter by question type', 'questionType', 'All types', ['MCQ', 'MSQ', 'NAT'].map(item => [item, item]))}
            {select('Filter by negative marking', 'negativeMarking', 'Any penalty', [['has_penalty', 'Has penalty'], ['zero', 'No penalty']])}
            {hasFilters && <button type="button" className={action} onClick={reset}>Reset filters</button>}
          </div>
          <div className={'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2 py-1.5 ' + (selectedIds.length ? 'border-teal-200 bg-teal-50' : 'border-sand-300 bg-cream-50')}>
            <span aria-live="polite" className="px-1 text-xs font-semibold text-teal-900">{selectedIds.length} selected</span>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={action} disabled={deleting || !selectedIds.length} onClick={() => setSelectedIds([])}>Clear selection</button>
              <button type="button" className={action + ' border-rose-200 text-rose-800 hover:bg-rose-50'} disabled={loading || deleting || !selectedIds.length} onClick={() => removeQuestions(selectedIds, true)}>
                <Trash2 className="h-3.5 w-3.5" /> {deleting ? 'Deleting…' : 'Delete selected'}
              </button>
            </div>
          </div>
        </div>
        {notice && <p role="status" className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900">{notice}</p>}
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm text-rose-800">{error} <button type="button" className="font-semibold underline" onClick={() => reload()}>Refresh</button></div>}
        <div aria-busy={loading} className="overflow-hidden rounded-xl border border-sand-300 bg-white">
          <div className={columns + ' hidden bg-cream-50 px-3 py-2 text-xs font-semibold text-slate-300 sm:grid'}>
            <span /><span>Question</span><span className="hidden xl:block">Subject</span><span>Level / type</span><span>Marks / penalty</span><span className="min-w-24 text-right">Actions</span>
          </div>
          {!error && !questions.length && <p role="status" className="p-6 text-sm text-slate-300">{loading ? 'Loading questions…' : (hasFilters ? 'No questions match the filters.' : 'No questions in the bank yet.')}</p>}
          {questions.map(question => (
            <div key={question.id} className="border-t border-sand-300 first:border-t-0">
              <div className={columns + ' px-3 py-2 ' + (selectedIds.includes(question.id) ? 'bg-teal-50' : 'hover:bg-[#fbfaf7]')}>
                <label className="grid min-h-9 cursor-pointer place-items-center">
                  <input type="checkbox" aria-label={`Select question: ${question.question}`} className="h-4 w-4 accent-teal-800"
                    checked={selectedIds.includes(question.id)} disabled={loading || deleting}
                    onChange={event => {
                      const checked = event.target.checked;
                      setSelectedIds(ids => checked ? [...ids, question.id] : ids.filter(id => id !== question.id));
                    }} />
                </label>
                <div className="min-w-0">
                  <button type="button" className="block w-full truncate text-left text-sm font-semibold text-slate-100 hover:text-teal-800 hover:underline" title={question.question} aria-expanded={preview === question.id} onClick={() => setPreview(previous => previous === question.id ? null : question.id)}>
                    {question.pyq && <span className="mr-1.5 text-xs font-bold text-teal-800">
                      {['PYQ', question.pyq.year, question.pyq.set, question.pyq.number && 'Q' + question.pyq.number].filter(Boolean).join(' · ')}
                    </span>}
                    {question.pyq?.body ?? question.question}
                  </button>
                  {question.questionCode && <p className="truncate font-mono text-xs text-teal-800" title={question.questionCode}>{question.questionCode}</p>}
                  <p className="flex items-center gap-1.5 truncate text-xs text-slate-300">
                    {question.imageUrl && <Image className="h-3.5 w-3.5 shrink-0" aria-label="Has image" />}
                    <span className="truncate">{question.topic || question.subjectName}</span>
                    <span className="shrink-0 sm:hidden">· {question.difficulty} · {question.questionType}</span>
                  </p>
                  <label className="mt-1 inline-flex min-h-7 cursor-pointer items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <input type="checkbox" className="h-4 w-4 accent-amber-700" checked={question.important === true}
                      aria-label={`Important question ${question.questionCode || question.id}`}
                      disabled={loading || deleting || marking} onChange={event => markImportant(question, event.target.checked)} />
                    Important
                  </label>
                </div>
                <span className="hidden truncate text-xs text-slate-300 xl:block">{question.subjectName}</span>
                <span className="hidden text-xs text-slate-200 sm:block">{question.difficulty} · {question.questionType}</span>
                <span className="hidden text-xs text-slate-200 sm:block">+{question.marks} / {question.negativeMarks ? '−' + question.negativeMarks : '0'}</span>
                <div className="flex justify-end gap-1">
                  <button type="button" className={action} aria-label={`Edit question ${question.questionCode || question.id}`} aria-haspopup="dialog" disabled={loading || deleting} onClick={() => setEditor({ question })}><Pencil className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Edit</span></button>
                  <button type="button" className={action + ' text-rose-800'} aria-label={`Delete question ${question.questionCode || question.id}`} disabled={loading || deleting} onClick={() => removeQuestions([question.id])}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              {preview === question.id && (
                <div className="space-y-2 border-t border-sand-300 bg-cream-50 p-3 text-sm text-slate-200">
                  {question.questionCode && <p className="break-all font-mono text-xs text-teal-900">Question ID {question.questionCode}</p>}
                  <p className="whitespace-pre-wrap break-words font-semibold">{question.question}</p>
                  <QuestionImage url={question.imageUrl} />
                  {Object.entries(question.options || {}).map(([letter, text]) => text && <p key={letter}>{letter}. {text}</p>)}
                  <p className="font-semibold text-teal-900">Answer: {question.correctAnswer}</p>
                  {question.explanation && <p className="whitespace-pre-wrap break-words">{question.explanation}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
        {pageCount > 1 && <div className="flex items-center justify-between gap-2">
          <button type="button" className={action} disabled={page <= 1 || loading || deleting} onClick={() => { setSelectedIds([]); setPage(value => value - 1); }}><ChevronLeft className="h-4 w-4" /> Previous</button>
          <span className="text-xs text-slate-300">Page {page} of {pageCount}</span>
          <button type="button" className={action} disabled={page >= pageCount || loading || deleting} onClick={() => { setSelectedIds([]); setPage(value => value + 1); }}>Next <ChevronRight className="h-4 w-4" /></button>
        </div>}
      </div>
      {editor && <QuestionModal isOpen defaultExamId={examId} defaultSubjectId={selection.subjectId} defaultTopic={selection.topic}
        defaultPyq={pyqsOnly ? { year: selection.pyqYear, set: selection.pyqSet } : null}
        initialQuestion={editor.question} startWithPhoto={editor.photo} onClose={() => setEditor(null)} onSave={saveQuestion} />}
      {bulkOpen && <BulkUploadModal isOpen examId={examId} pyqsOnly={pyqsOnly} onClose={() => setBulkOpen(false)} onUploadSuccess={count => { reset(); reload(count + (count === 1 ? ' question imported.' : ' questions imported.')); }} />}
    </section>
  );
}
