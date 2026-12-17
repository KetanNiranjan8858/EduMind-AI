import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Pencil, RefreshCw, Search } from 'lucide-react';
import { fetchAdminQuestions, fetchQuestionReports, resolveQuestionReport, updateAdminQuestion } from '../../utils/api';
import { examTracks } from '../../data/examTracks';
import { questionReportReasons } from '../examprep/ReportQuestionButton';
import QuestionImage from '../QuestionImage';
import QuestionModal from './QuestionModal';
import { useAdminPasswordConfirmation } from './AdminPasswordConfirmation';

const initialFilters = { search: '', status: 'open', reason: '', subjectId: '', page: 1 };
const field = 'min-h-9 min-w-0 rounded-lg border border-sand-300 bg-white px-2.5 text-sm text-slate-100 focus-visible:outline-teal-800';
const button = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-teal-800 hover:bg-cream-50 disabled:opacity-45';

export default function AdminQuestionReports({ examId }) {
  const confirmAdminChange = useAdminPasswordConfirmation();
  const [filters, setFilters] = useState(initialFilters);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(null);
  const [editor, setEditor] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(() => {
      fetchQuestionReports({ ...filters, examId, search: filters.search.trim() })
        .then(data => { if (active) setResult(data); })
        .catch(err => { if (active) { setResult(null); setError(err.message); } })
        .finally(() => { if (active) setLoading(false); });
    }, filters.search ? 180 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [examId, filters, refresh]);

  function changeFilter(key, value) {
    setFilters(previous => ({ ...previous, page: 1, [key]: value }));
    setNotice('');
  }

  async function openQuestion(report) {
    setBusy(report.id);
    setError('');
    try {
      const { questions } = await fetchAdminQuestions({ examId, questionId: report.questionId, limit: 1 });
      const question = questions.find(item => item.id === report.questionId && item.examId === examId);
      if (!question) throw new Error('This question is no longer in this exam bank. You can still review the report.');
      setEditor(question);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  async function resolve(report) {
    setBusy(report.id);
    setError('');
    setNotice('');
    try {
      await confirmAdminChange('Mark this question report as resolved?', password => resolveQuestionReport(report.id, password));
      setNotice('Report marked resolved.');
      setRefresh(value => value + 1);
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="reported-questions-title" className="space-y-3 p-3 sm:p-5">
      <div className="space-y-3 rounded-xl border border-sand-300 bg-white p-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="reported-questions-title" className="text-lg font-bold">Reported Questions</h2>
          <button type="button" className={button} onClick={() => setRefresh(value => value + 1)}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </button>
        </header>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <label className="relative col-span-2 sm:min-w-48 sm:flex-1">
            <span className="sr-only">Search reported questions</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-300" />
            <input type="search" value={filters.search} placeholder="Search question, topic, or report details"
              onChange={event => changeFilter('search', event.target.value)} className={field + ' w-full pl-8'} />
          </label>
          <select aria-label="Filter by report status" value={filters.status} className={field} onChange={event => changeFilter('status', event.target.value)}>
            <option value="open">Open reports</option><option value="resolved">Resolved reports</option><option value="all">All statuses</option>
          </select>
          <select aria-label="Filter by reason" value={filters.reason} className={field} onChange={event => changeFilter('reason', event.target.value)}>
            <option value="">All reasons</option>
            {Object.entries(questionReportReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Filter by subject" value={filters.subjectId} className={field + ' col-span-2 sm:max-w-48'} onChange={event => changeFilter('subjectId', event.target.value)}>
            <option value="">All subjects</option>
            {examTracks.filter(exam => exam.id === examId).map(exam => (
              <optgroup key={exam.id} label={exam.name}>
                {exam.subjects.filter(subject => subject.id !== 'all').map(subject => (
                  <option key={subject.id} value={subject.id}>{subject.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      {notice && <p role="status" className="rounded-lg bg-teal-50 p-2.5 text-sm text-teal-900">{notice}</p>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-800">{error}</p>}
      {loading ? <p role="status" className="p-3 text-sm text-slate-300">Loading reports…</p> : result && (
        <>
          <p className="px-1 text-xs text-slate-300">{result.total} {result.total === 1 ? 'report' : 'reports'}</p>
          {result.reports.length === 0 ? (
            <p className="rounded-xl border border-sand-300 bg-white p-4 text-sm text-slate-300">No reports match these filters.</p>
          ) : (
            <ul className="divide-y divide-sand-300 rounded-xl border border-sand-300 bg-white">
              {result.reports.map(report => (
                <li key={report.id} className="space-y-2 px-3 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-cream-100 px-2 py-0.5 font-semibold text-teal-900">{questionReportReasons[report.reason]}</span>
                    <span className="font-semibold">{report.status === 'open' ? 'Open' : 'Resolved'}</span>
                    <span className="text-slate-300">{[report.subjectName, report.topic].filter(Boolean).join(' · ')}</span>
                    <time dateTime={report.createdAt} className="text-slate-300">{new Date(report.createdAt).toLocaleDateString()}</time>
                  </div>
                  <details className="min-w-0">
                    <summary className="cursor-pointer text-sm font-semibold"><span className="inline-block max-w-[calc(100%-1.25rem)] truncate align-bottom">{report.question}</span></summary>
                    <div className="mt-2 space-y-2">
                      <p className="whitespace-pre-wrap break-words text-sm">{report.question}</p>
                      <QuestionImage url={report.imageUrl} />
                      <p className="break-all text-xs text-slate-300">Question ID {report.questionCode || report.questionId}</p>
                    </div>
                  </details>
                  {report.details && <p className="whitespace-pre-wrap break-words rounded-lg bg-cream-50 p-2 text-sm text-slate-200">{report.details}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={button} aria-haspopup="dialog" aria-label={`Edit question ${report.questionCode || report.questionId}`} disabled={Boolean(busy)} onClick={() => openQuestion(report)}>
                      <Pencil aria-hidden="true" className="h-3.5 w-3.5" /> Edit question
                    </button>
                    {report.status === 'open' && (
                      <button type="button" className={button} disabled={Boolean(busy)} onClick={() => resolve(report)}>
                        <Check aria-hidden="true" className="h-3.5 w-3.5" /> Mark resolved
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {result.pageCount > 1 && (
            <div className="flex items-center justify-between gap-2">
              <button type="button" className={button} disabled={result.page <= 1} onClick={() => changeFilter('page', result.page - 1)}><ChevronLeft className="h-3.5 w-3.5" /> Previous</button>
              <span className="text-xs text-slate-300">Page {result.page} of {result.pageCount}</span>
              <button type="button" className={button} disabled={result.page >= result.pageCount} onClick={() => changeFilter('page', result.page + 1)}>Next <ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          )}
        </>
      )}

      {editor && <QuestionModal isOpen initialQuestion={editor} onClose={() => setEditor(null)}
        onSave={async (payload, id, password) => { await updateAdminQuestion(id, payload, password); setNotice('Question updated.'); setRefresh(value => value + 1); }} />}
    </section>
  );
}
