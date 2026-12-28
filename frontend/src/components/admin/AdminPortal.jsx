import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, ExternalLink, FileText, Flag, LayoutDashboard, Library, Mail, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { examDashboardStatus, examTracks, getExamTrack, setExamDashboardStatus } from '../../data/examTracks';
import { fetchCandidateMessages } from '../../utils/api';
import SidebarToggle from '../SidebarToggle';
import ThemeToggle from '../ThemeToggle';
import AdminExamDashboard from './AdminExamDashboard';
import AdminQuestionManager from './AdminQuestionManager';
import AdminQuestionReports from './AdminQuestionReports';
import AdminMockTestManager from './AdminMockTestManager';
import AdminStudentManager from './AdminStudentManager';
import AdminLibraryManager from './AdminLibraryManager';
import AdminCandidateMessages from './AdminCandidateMessages';

const sections = [
  { id: 'dashboard', label: 'Edit Dashboard', icon: LayoutDashboard },
  { id: 'questions', label: 'Question Bank', icon: BookOpen },
  { id: 'pyqs', label: 'PYQs', icon: FileText },
  { id: 'mocktests', label: 'Mock Tests', icon: Sparkles },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'reports', label: 'Reported Questions', icon: Flag },
  { id: 'messages', label: 'Candidate Messages', icon: Mail },
  { id: 'students', label: 'Students', icon: Users }
];

export default function AdminPortal({ currentUser, onPreviewLibrary, onPreviewDashboard, onLaunchExam }) {
  const [expanded, setExpanded] = useState(true);
  const [examId, setExamId] = useState('gate_cs');
  const exam = getExamTrack(examId);
  const [activeSection, setActiveSection] = useState('questions');
  const [, refreshVisibility] = useState(0);
  const [messageCounts, setMessageCounts] = useState({});
  const viewport = useRef(null);
  const content = useRef(null);
  const navLink = 'ui-secondary';

  function updateMessageCount(scope, count) {
    setMessageCounts(previous => ({ ...previous, [scope]: count }));
  }

  useEffect(() => {
    viewport.current.scrollTop = 0;
    content.current.scrollTop = 0;
  }, [activeSection, examId]);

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
    <div ref={viewport} className="admin-portal">
      <header className="admin-header">
        <div className="admin-bar">
          <div className="admin-identity flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-button text-white">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-ink">Exam Prep Admin</h1>
              <p className="truncate text-xs text-body">{exam.name} · {currentUser.name}</p>
            </div>
          </div>
          <div className="admin-actions">
            <label className="admin-exam">
              <span className="sr-only">Exam dashboard</span>
              <select value={examId} onChange={event => setExamId(event.target.value)}
                className="ui-field min-h-9 min-w-0 max-w-full px-2 text-sm">
                {examTracks.map(track => <option key={track.id} value={track.id}>{track.name}
                  {examDashboardStatus(track.id) === 'deleted' ? ' (deleted)' : examDashboardStatus(track.id) === 'coming-soon' ? ' (coming soon)' : ''}
                </option>)}
              </select>
            </label>
            <button type="button" onClick={() => onPreviewDashboard(examId)} className={navLink} aria-label="Exam Prep" title="Exam Prep">
              <ArrowLeft className="h-4 w-4" /><span>Exam Prep</span>
            </button>
            <button type="button" onClick={() => onPreviewLibrary(examId)} className={navLink} aria-label="Preview student library" title="Preview student library">
              <ExternalLink className="h-4 w-4" /><span>Preview student library</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
        <div className="admin-picker">
          <select aria-label="Admin section" value={activeSection} onChange={event => setActiveSection(event.target.value)}
            className="ui-field min-h-10 w-full min-w-0 px-2 text-sm font-semibold">
            {sections.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}{id === 'messages' && messageCounts[examId] > 0 ? ' (' + messageCounts[examId] + ' unsolved)' : ''}
              </option>
            ))}
          </select>
          {messageCounts[examId] > 0 && (
            <button type="button" onClick={() => setActiveSection('messages')}
              aria-label={'View ' + messageCounts[examId] + ' unsolved messages'}
              className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-rose px-2 text-xs font-bold text-white">
              <Mail size={16} aria-hidden="true" /> {messageCounts[examId]}
            </button>
          )}
        </div>
      </header>
      <aside className="admin-rail" data-collapsed={!expanded || undefined}>
        <SidebarToggle expanded={expanded} onToggle={() => setExpanded(value => !value)} controls="admin-links" label="admin navigation" />
        <nav id="admin-links" aria-label="Admin sections">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-label={label} title={!expanded ? label : undefined}
              aria-pressed={activeSection === id}
              onClick={() => setActiveSection(id)}
              className="admin-link"
            >
              <Icon className="h-4 w-4" aria-hidden="true" /><span className="admin-link-text">{label}</span>
              {id === 'messages' && messageCounts[examId] > 0 && (
                <span aria-label={messageCounts[examId] + ' unsolved messages'} className="inline-grid min-h-5 min-w-5 place-items-center rounded-full bg-rose px-1 text-xs font-bold text-white">{messageCounts[examId]}</span>
              )}
            </button>
          ))}
        </nav>
      </aside>
      <main ref={content} className="admin-main">
        <div className="mx-auto max-w-7xl">
          {activeSection === 'questions' || activeSection === 'pyqs' ? (
            <AdminQuestionManager key={examId + activeSection} examId={examId} pyqsOnly={activeSection === 'pyqs'} />
          ) : activeSection === 'reports' ? (
            <AdminQuestionReports key={examId} examId={examId} />
          ) : activeSection === 'messages' ? (
            <AdminCandidateMessages key={examId} exam={exam} onCountChange={updateMessageCount} />
          ) : activeSection === 'students' ? (
            <AdminStudentManager key={examId} exam={exam} />
          ) : activeSection === 'library' ? (
            <AdminLibraryManager key={examId} examId={examId} examName={exam.name} />
          ) : activeSection === 'dashboard' ? (
            <AdminExamDashboard key={examId} exam={exam} onPreview={() => onPreviewDashboard(examId)} onManage={setActiveSection}
              onStatusChange={(id, status) => { setExamDashboardStatus(id, status); refreshVisibility(value => value + 1); }} />
          ) : (
            <AdminMockTestManager key={examId} examId={examId} onLaunchExam={onLaunchExam} />
          )}
        </div>
      </main>
    </div>
  );
}
