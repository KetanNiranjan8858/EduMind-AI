import React, { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, ExternalLink, Flag, LayoutDashboard, Library, Mail, Plus, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { examDashboardStatus, examTracks, getExamTrack, registerExamTrack, setExamDashboardStatus } from '../../data/examTracks';
import { fetchCandidateMessages } from '../../utils/api';
import ThemeToggle from '../ThemeToggle';
import AdminExamDashboard from './AdminExamDashboard';
import AdminQuestionManager from './AdminQuestionManager';
import AdminQuestionReports from './AdminQuestionReports';
import AdminMockTestManager from './AdminMockTestManager';
import AdminStudentManager from './AdminStudentManager';
import AdminLibraryManager from './AdminLibraryManager';
import AdminCandidateMessages from './AdminCandidateMessages';
import AdminCreateExamDashboard from './AdminCreateExamDashboard';

const sections = [
  { id: 'questions', label: 'Question Bank', icon: BookOpen },
  { id: 'reports', label: 'Reported Questions', icon: Flag },
  { id: 'messages', label: 'Candidate Messages', icon: Mail },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'mocktests', label: 'Mock Tests', icon: Sparkles },
  { id: 'dashboard', label: 'Dashboard Settings', icon: LayoutDashboard }
];

export default function AdminPortal({ currentUser, onPreviewLibrary, onPreviewDashboard, onLaunchExam }) {
  const [examId, setExamId] = useState('gate_cs');
  const exam = getExamTrack(examId);
  const [activeSection, setActiveSection] = useState('questions');
  const [showCreate, setShowCreate] = useState(false);
  const [, refreshVisibility] = useState(0);
  const [messageCounts, setMessageCounts] = useState({});
  const navLink = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-teal-800 hover:bg-cream-50';

  function openNewDashboard({ exam: createdExam, status }) {
    registerExamTrack(createdExam);
    setExamDashboardStatus(createdExam.id, status);
    setExamId(createdExam.id);
    setActiveSection('dashboard');
    setShowCreate(false);
  }

  function updateMessageCount(scope, count) {
    setMessageCounts(previous => ({ ...previous, [scope]: count }));
  }

  useEffect(() => {
    let active = true;
    function refresh() {
      fetchCandidateMessages({ examId, status: 'open', page: 1 })
        .then(data => { if (active) updateMessageCount(examId, data.openCount); })
        .catch(() => {});
    }
    refresh();
    const timer = setInterval(refresh, 30_000);
    return () => { active = false; clearInterval(timer); };
  }, [examId]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#f7f5ef] text-slate-100">
      <header className="shrink-0 border-b border-sand-300 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-800 text-white">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-teal-900">Exam Prep Admin</h1>
              <p className="truncate text-xs text-slate-300">{exam.name} · {currentUser.name}</p>
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap gap-2">
            <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold">
              Exam dashboard
              <select value={examId} onChange={event => setExamId(event.target.value)}
                className="min-h-9 min-w-0 max-w-full rounded-lg border border-sand-300 bg-white px-2 text-sm">
                {examTracks.map(track => <option key={track.id} value={track.id}>{track.name}
                  {examDashboardStatus(track.id) === 'deleted' ? ' (deleted)' : examDashboardStatus(track.id) === 'coming-soon' ? ' (coming soon)' : ''}
                </option>)}
              </select>
            </label>
            <button type="button" onClick={() => setShowCreate(value => !value)} aria-expanded={showCreate}
              aria-controls="new-exam-dashboard" className={navLink}>
              <Plus className="h-4 w-4" aria-hidden="true" /> New exam dashboard
            </button>
            <button type="button" onClick={() => onPreviewDashboard(examId)} className={navLink}>
              <ArrowLeft className="h-4 w-4" /> Exam Prep
            </button>
            <button type="button" onClick={() => onPreviewLibrary(examId)} className={navLink}>
              <ExternalLink className="h-4 w-4" /> Preview student library
            </button>
            <ThemeToggle />
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 pb-3 sm:hidden">
          <select aria-label="Admin section" value={activeSection} onChange={event => setActiveSection(event.target.value)}
            className="min-h-10 w-full min-w-0 rounded-lg border border-sand-300 bg-white px-2 text-sm font-semibold">
            {sections.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}{id === 'messages' && messageCounts[examId] > 0 ? ' (' + messageCounts[examId] + ' unsolved)' : ''}
              </option>
            ))}
          </select>
          {messageCounts[examId] > 0 && (
            <span aria-label={messageCounts[examId] + ' unsolved messages'} className="grid min-h-5 min-w-5 shrink-0 place-items-center rounded-full bg-red-700 px-1 text-xs font-bold text-white">{messageCounts[examId]}</span>
          )}
        </div>
        <nav aria-label="Admin sections" className="mx-auto hidden max-w-7xl flex-wrap gap-1.5 px-6 pb-3 sm:flex">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={activeSection === id}
              onClick={() => setActiveSection(id)}
              className={'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ' +
                (activeSection === id ? 'bg-teal-800 text-white' : 'bg-cream-50 text-teal-800 hover:bg-cream-200')}
            >
              <Icon className="h-4 w-4" aria-hidden="true" /> {label}
              {id === 'messages' && messageCounts[examId] > 0 && (
                <span aria-label={messageCounts[examId] + ' unsolved messages'} className="inline-grid min-h-5 min-w-5 place-items-center rounded-full bg-red-700 px-1 text-xs font-bold text-white">{messageCounts[examId]}</span>
              )}
            </button>
          ))}
        </nav>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-7xl">
          {showCreate && <AdminCreateExamDashboard onCreate={openNewDashboard} onClose={() => setShowCreate(false)} />}
          {activeSection === 'questions' ? (
            <AdminQuestionManager key={examId} examId={examId} />
          ) : activeSection === 'reports' ? (
            <AdminQuestionReports key={examId} examId={examId} />
          ) : activeSection === 'messages' ? (
            <AdminCandidateMessages key={examId} exam={exam} onCountChange={updateMessageCount} />
          ) : activeSection === 'students' ? (
            <AdminStudentManager key={examId} exam={exam} />
          ) : activeSection === 'library' ? (
            <AdminLibraryManager key={examId} examId={examId} examName={exam.name} />
          ) : activeSection === 'dashboard' ? (
            <AdminExamDashboard key={examId} exam={exam} onPreview={() => onPreviewDashboard(examId)}
              onStatusChange={(id, status) => { setExamDashboardStatus(id, status); refreshVisibility(value => value + 1); }} />
          ) : (
            <AdminMockTestManager key={examId} examId={examId} onLaunchExam={onLaunchExam} />
          )}
        </div>
      </main>
    </div>
  );
}
