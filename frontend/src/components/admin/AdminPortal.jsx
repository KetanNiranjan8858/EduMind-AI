import React, { useEffect, useState } from 'react';
import { Eye, BookOpen, ExternalLink, Flag, LayoutDashboard, Library, Mail, Plus, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { examDashboardStatus, examTracks, getExamTrack, registerExamTrack, setExamDashboardStatus } from '../../data/examTracks';
import { fetchCandidateMessages } from '../../utils/api';
import './AdminPortal.css';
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

export default function AdminPortal({ currentUser, search, onNavigate, onPreviewLibrary, onPreviewDashboard, onLaunchExam }) {
  const query = new URLSearchParams(search);
  const exam = getExamTrack(query.get('exam'));
  const examId = exam.id;
  const activeSection = sections.find(item => item.id === query.get('section'))?.id || 'questions';
  const [showCreate, setShowCreate] = useState(false);
  const [, refreshVisibility] = useState(0);
  const [messageCounts, setMessageCounts] = useState({});
  const openCount = messageCounts[examId] || 0;
  useEffect(() => { setShowCreate(false); }, [examId, activeSection]);

  function openNewDashboard({ exam: createdExam, status }) {
    registerExamTrack(createdExam);
    setExamDashboardStatus(createdExam.id, status);
    onNavigate(createdExam.id, 'dashboard');
    setShowCreate(false);
  }

  function updateMessageCount(scope, count) {
    setMessageCounts(previous => ({ ...previous, [scope]: count }));
  }

  useEffect(() => {
    if (activeSection === 'messages') return;
    let active = true;
    function refresh() {
      if (document.hidden) return;
      fetchCandidateMessages({ examId, status: 'open', page: 1 })
        .then(data => { if (active) updateMessageCount(examId, data.openCount); })
        .catch(() => {});
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    const timer = setInterval(refresh, 30_000);
    return () => { active = false; clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [examId, activeSection]);

  useEffect(() => {
    if (showCreate) document.getElementById('new-exam-dashboard')?.scrollIntoView({ block: 'start' });
  }, [showCreate]);

  return (
    <div className="admin-portal">
      <header className="admin-bar">
        <div className="admin-toolbar">
          <div className="admin-identity">
            <ShieldCheck aria-hidden="true" size={26} />
            <div><h1>Exam Prep Admin</h1><p>{currentUser.name}</p></div>
          </div>
          <label className="admin-scope">
            <span>Managing</span>
            <select value={examId} aria-label="Exam dashboard" onChange={event => onNavigate(event.target.value, activeSection)}>
              {examTracks.map(track => <option key={track.id} value={track.id}>{track.name}
                {examDashboardStatus(track.id) === 'deleted' ? ' (deleted)' : examDashboardStatus(track.id) === 'coming-soon' ? ' (coming soon)' : ''}
              </option>)}
            </select>
          </label>
          <div className="admin-actions">
            <button type="button" onClick={() => onPreviewDashboard(examId)}><Eye size={16} aria-hidden="true" />Student view</button>
            <button type="button" onClick={() => onPreviewLibrary(examId)}><ExternalLink size={15} aria-hidden="true" />Preview library</button>
            <button type="button" onClick={() => setShowCreate(value => !value)} aria-expanded={showCreate}
              aria-controls="new-exam-dashboard"><Plus size={16} aria-hidden="true" />New exam</button>
          </div>
          <ThemeToggle />
        </div>
        <nav className="admin-sections" aria-label="Admin sections">
          {sections.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={activeSection === id} onClick={() => onNavigate(examId, id)}>
              <Icon size={16} aria-hidden="true" />{label}
              {id === 'messages' && openCount > 0 && <span className="admin-count" aria-label={openCount + ' open messages'}>{openCount}</span>}
            </button>
          ))}
        </nav>
        <div className="admin-mobile">
          <select aria-label="Admin section" value={activeSection} onChange={event => onNavigate(examId, event.target.value)}>
            {sections.map(({ id, label }) => <option key={id} value={id}>
              {label}{id === 'messages' && openCount ? ' (' + openCount + ' open)' : ''}
            </option>)}
          </select>
          {openCount > 0 && <button type="button" onClick={() => onNavigate(examId, 'messages')} aria-label={openCount + ' open messages'}>
            <Mail size={16} aria-hidden="true" /><span className="admin-count">{openCount}</span>
          </button>}
        </div>
      </header>
      <main className="admin-content" key={examId + ':' + activeSection}>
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
