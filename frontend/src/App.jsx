import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import SourcePanel from './components/SourcePanel';
import ChatHub from './components/ChatHub';
import AIStudio from './components/AIStudio';
import NoteModal from './components/NoteModal';
import SourcePreviewModal from './components/SourcePreviewModal';
import WorkspaceModal from './components/WorkspaceModal';
import HistoryModal from './components/HistoryModal';
import LoginModal from './components/LoginModal';
import CandidateMobileForm from './components/CandidateMobileForm';
import { AdminPasswordConfirmation } from './components/admin/AdminPasswordConfirmation';
import LandingPage from './components/LandingPage';
import DashboardHeader from './components/DashboardHeader';
import DashboardAccessGate from './components/DashboardAccessGate';
import ExamPrepDashboard from './components/ExamPrepDashboard';
import { examDashboardStatus, examPrepPath, examPrepRoute, examTracks, getExamTrack, isExamPrepTrack, loadExamTracks, profileExamTrack } from './data/examTracks';
import StudyTaskAlerts from './components/examprep/StudyTaskAlerts';
import AdminAccessGate from './components/admin/AdminAccessGate';
import ResizeHandle from './components/ResizeHandle';
import PanelNavigation from './components/PanelNavigation';

import {
  authSession,
  authLogout,
  fetchWorkspaces,
  createWorkspace,
  updateWorkspace,
  deleteWorkspace,
  fetchSources,
  uploadFiles,
  createNote,
  deleteSource,
  generateQuiz,
  fetchExamHistory,
  fetchPracticeActivity,
  savePracticeActivity,
  fetchExamPrepQuestions,
  saveExamAttempt,
  deleteExamAttempt
} from './utils/api';
import { calculateScore } from './utils/helpers';
import useStudyTasks from './utils/useStudyTasks';
import { currentQuestionStreak, practiceRunsToSync, recordDailyActivity } from './utils/dailyActivity';
import { buildPrepPerformance, summarizePaper } from './utils/prepPerformance';
import { clearRouteSnapshots, readRouteSnapshot, saveRouteSnapshot } from './utils/routeSnapshots';
import { emptyStudyProgress, loadStudyProgress, previousWeeklyBest, recordStudyResult, studyQuestionKey, updateBookmark, weeklyScores } from './utils/studyProgress';

const AnalyticsView = lazy(() => import('./components/AnalyticsView'));
const ExamView = lazy(() => import('./components/ExamView'));
const QuickPracticeView = lazy(() => import('./components/examprep/QuickPracticeView'));
const StudentProfileDashboard = lazy(() => import('./components/StudentProfileDashboard'));
const AdminPortal = lazy(() => import('./components/admin/AdminPortal'));

const emptyQuestions = [];
const profilePath = '/profile';
const studioPath = '/studio';

const studioPanels = [
  { id: 'sources', label: 'Sources' },
  { id: 'chat', label: 'Tutor chat' },
  { id: 'assessments', label: 'Assessments' }
];

function readCachedQuiz(key, result = false) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    const questions = (result ? value?.quiz : value)?.questions;
    return Array.isArray(questions) && questions.length && questions.every(question => question && typeof question === 'object')
      ? value : null;
  } catch { return null; }
}

function notifySessionChange() {
  try { localStorage.setItem('edumind_session_changed', String(Date.now())); } catch {}
}

function pageMode(location = window.location) {
  const path = location.pathname.toLowerCase().replace(/\/$/, '') || '/';
  if (path === profilePath) return 'profile';
  if (path === '/admin') return 'admin';
  if (examPrepRoute(path)) return 'examprep';
  if (path === '/exam') return 'exam';
  if (path === '/practice-session') return 'quick-practice';
  if (path === '/results') return 'analytics';
  if (path === studioPath) return 'studio';
  if (path !== '/') return 'not-found';
  const mode = new URLSearchParams(location.search).get('mode');
  if (mode === 'admin' || mode === 'studio') return mode;
  if (mode === 'cbt' || mode === 'exam') return 'exam';
  if (mode === 'examprep' || mode === 'prep') return 'examprep';
  return 'landing';
}

function readRouteLocation() {
  const { pathname, search, hash } = window.location;
  return { path: pathname + search + hash, search, entry: window.history.state || {} };
}

function prepRouteContext() {
  return examPrepRoute(window.location.pathname.toLowerCase()) || window.history.state?.prep || {};
}

export default function App() {
  const [viewMode, setViewMode] = useState(pageMode);

  const [routeLocation, setRouteLocation] = useState(readRouteLocation);
  const [prepExamId, setPrepExamId] = useState(() => prepRouteContext().examId || 'gate_cs');
  const [prepSection, setPrepSection] = useState(() => prepRouteContext().section || 'overview');
  const [catalogRevision, setCatalogRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadExamTracks(controller.signal).catch(error => {
      if (error.name !== 'AbortError') console.warn(error.message);
    }).finally(() => {
      if (controller.signal.aborted) return;
      setCatalogRevision(value => value + 1);
      const examRoute = examPrepRoute(window.location.pathname.toLowerCase());
      if (examRoute && viewMode === 'not-found') {
        setPrepExamId(examRoute.examId);
        setPrepSection(examRoute.section);
        setViewMode('examprep');
      }
    });
    return () => controller.abort();
  }, [viewMode]);

  // User Authentication State
  const [currentUser, setCurrentUser] = useState(null);
  const accountRef = useRef(null);
  accountRef.current = currentUser?.id || null;
  const [sessionReady, setSessionReady] = useState(false);
  useEffect(() => {
    let active = true;
    try { localStorage.removeItem('edumind_user'); } catch {}
    authSession().then(user => {
      if (active && !accountRef.current) setCurrentUser(user);
    }).catch(err => console.warn(err.message)).finally(() => {
      if (active) setSessionReady(true);
    });
    return () => { active = false; };
  }, []);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginPromptMessage, setLoginPromptMessage] = useState('');
  const supportLogin = useRef(false);

  // Workspace State
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState('ws_default');
  const workspaceRef = useRef(activeWorkspaceId);
  workspaceRef.current = activeWorkspaceId;
  const workspaceIsCurrent = () => accountRef.current === currentUser?.id && workspaceRef.current === activeWorkspaceId;
  const [loadedWorkspaceAccount, setLoadedWorkspaceAccount] = useState(null);
  const [isWorkspaceModalOpen, setIsWorkspaceModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // Pinned Workspaces State
  const [pinnedIds, setPinnedIds] = useState([]);

  // Dynamic window width for real-time main content calculation
  const [windowWidth, setWindowWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [isResizing, setIsResizing] = useState(false);
  const [studioPanel, setStudioPanel] = useState('chat');

  // Draggable sidebar widths with localStorage persistence
  const [leftSidebarWidth, setLeftSidebarWidth] = useState(() => {
    try {
      const saved = localStorage.getItem('edumind_sidebar_width');
      const parsed = parseInt(saved, 10);
      return !isNaN(parsed) && parsed >= 220 && parsed <= 560 ? parsed : 320;
    } catch {
      return 320;
    }
  });

  const [rightSidebarWidth, setRightSidebarWidth] = useState(() => {
    try {
      const saved = localStorage.getItem('edumind_right_sidebar_width');
      const parsed = parseInt(saved, 10);
      return !isNaN(parsed) && parsed >= 260 && parsed <= 560 ? parsed : 352;
    } catch {
      return 352;
    }
  });

  // Calculate dynamic main content width in real time
  const mainContentWidth = windowWidth < 1100 ? windowWidth - 16 : windowWidth - Math.min(leftSidebarWidth, windowWidth * 0.30) - Math.min(rightSidebarWidth, windowWidth * 0.30) - 56;

  const handleLeftSidebarResize = useCallback((clientX) => {
    const minWidth = 220;
    const maxWidth = 560;
    const clamped = Math.max(minWidth, Math.min(maxWidth, clientX));
    setLeftSidebarWidth(clamped);
  }, []);

  const handleLeftSidebarDragEnd = useCallback((clientX) => {
    setIsResizing(false);
    const minWidth = 220;
    const maxWidth = 560;
    const clamped = Math.max(minWidth, Math.min(maxWidth, clientX));
    try {
      localStorage.setItem('edumind_sidebar_width', clamped.toString());
    } catch {}
  }, []);

  const handleLeftSidebarReset = useCallback(() => {
    setLeftSidebarWidth(320);
    try {
      localStorage.removeItem('edumind_sidebar_width');
    } catch {}
  }, []);

  const handleRightSidebarResize = useCallback((clientX) => {
    const minWidth = 260;
    const maxWidth = 560;
    const newWidth = window.innerWidth - clientX;
    const clamped = Math.max(minWidth, Math.min(maxWidth, newWidth));
    setRightSidebarWidth(clamped);
  }, []);

  const handleRightSidebarDragEnd = useCallback((clientX) => {
    setIsResizing(false);
    const minWidth = 260;
    const maxWidth = 560;
    const newWidth = window.innerWidth - clientX;
    const clamped = Math.max(minWidth, Math.min(maxWidth, newWidth));
    try {
      localStorage.setItem('edumind_right_sidebar_width', clamped.toString());
    } catch {}
  }, []);

  const handleRightSidebarReset = useCallback(() => {
    setRightSidebarWidth(352);
    try {
      localStorage.removeItem('edumind_right_sidebar_width');
    } catch {}
  }, []);

  // Active Workspace Data
  const [sources, setSources] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loadingSources, setLoadingSources] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [studioExamHistory, setStudioExamHistory] = useState([]);
  const [examPrepHistory, setExamPrepHistory] = useState([]);
  const [practiceActivity, setPracticeActivity] = useState([]);

  // Modals
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [previewSource, setPreviewSource] = useState(null);

  const [recentQuizzes, setRecentQuizzes] = useState([]);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [snapshotRevision, setSnapshotRevision] = useState(0);
  const [latestResults, setLatestResults] = useState({});
  const [questionBanks, setQuestionBanks] = useState({});
  const [bankRevision, setBankRevision] = useState(0);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [historyError, setHistoryError] = useState(false);
  const latestResult = latestResults[prepExamId];
  const prepQuestions = questionBanks[prepExamId] || emptyQuestions;
  const [studyProgress, setStudyProgress] = useState(emptyStudyProgress);
  const studyProgressRef = useRef(emptyStudyProgress);
  const [loadedExamAccount, setLoadedExamAccount] = useState(null);
  const accountKey = currentUser?.id || 'guest';
  const routeSnapshot = useMemo(() => accountKey === 'guest' ? undefined : readRouteSnapshot(accountKey, routeLocation.entry.snapshotId),
    [accountKey, routeLocation.entry.snapshotId, snapshotRevision]);
  const examResultData = routeSnapshot?.mode === 'analytics' ? routeSnapshot.data : null;
  const practiceQuiz = routeSnapshot?.mode === 'quick-practice' ? routeSnapshot.data : null;
  const examOrigin = routeSnapshot?.origin || 'studio';
  const studyTasks = useStudyTasks(accountKey, sessionReady && Boolean(currentUser));
  const quizStorageKey = 'edumind_active_exam_' + accountKey;
  const originStorageKey = 'edumind_exam_origin_' + accountKey;
  const resultStorageKey = 'edumind_latest_exam_prep_result_' + accountKey;
  const sscResultStorageKey = 'edumind_latest_ssc_chsl_result_' + accountKey;
  const customResultPrefix = 'edumind_latest_exam_' + accountKey + '_';
  const resultKeyFor = useCallback(examId => {
    if (examId === 'gate_cs') return resultStorageKey;
    if (examId === 'ssc_chsl') return sscResultStorageKey;
    return customResultPrefix + examId;
  }, [resultStorageKey, sscResultStorageKey, customResultPrefix]);
  const studyStorageKey = 'edumind_study_progress_' + accountKey;

  useEffect(() => {
    if (!sessionReady || !currentUser) return;
    const readExam = () => {
      setActiveQuiz(readCachedQuiz(quizStorageKey));
      setLatestResults(Object.fromEntries(examTracks.map(({ id }) => [id, readCachedQuiz(resultKeyFor(id), true)])));
      setLoadedExamAccount(accountKey);
    };
    readExam();
    const handleChange = event => {
      if (event.key === quizStorageKey || event.key === resultStorageKey || event.key === sscResultStorageKey || event.key?.startsWith(customResultPrefix)) readExam();
    };
    window.addEventListener('storage', handleChange);
    return () => window.removeEventListener('storage', handleChange);
  }, [sessionReady, currentUser?.id, accountKey, quizStorageKey, resultStorageKey, sscResultStorageKey, customResultPrefix, resultKeyFor, catalogRevision]);

  useEffect(() => {
    if (!sessionReady || !currentUser) return;
    function readProgress() {
      const saved = loadStudyProgress(studyStorageKey);
      studyProgressRef.current = saved;
      setStudyProgress(saved);
    }
    function handleChange(event) {
      if (event.key === studyStorageKey) readProgress();
    }
    readProgress();
    window.addEventListener('storage', handleChange);
    return () => window.removeEventListener('storage', handleChange);
  }, [sessionReady, currentUser?.id, studyStorageKey]);

  const showPrepAnalytics = viewMode === 'analytics' && examOrigin === 'examprep';
  const [activityNow, setActivityNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setActivityNow(Date.now());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  const studyStreak = useMemo(() => currentQuestionStreak(examPrepHistory, practiceActivity, studyProgress, new Date(activityNow)),
    [examPrepHistory, practiceActivity, studyProgress, activityNow]);
  const loadPrepBank = showPrepAnalytics || (viewMode === 'examprep' && catalogRevision > 0 &&
    (currentUser?.role === 'admin' || examDashboardStatus(prepExamId) === 'visible'));
  useEffect(() => {
    if (!currentUser || !sessionReady || !loadPrepBank) return;
    const controller = new AbortController();
    fetchExamPrepQuestions({ examId: prepExamId, signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) setQuestionBanks(banks => ({ ...banks, [prepExamId]: result.questions || [] }));
    }).catch(() => {
      if (!controller.signal.aborted) setQuestionBanks(banks => ({ ...banks, [prepExamId]: banks[prepExamId] || null }));
    });
    return () => controller.abort();
  }, [currentUser?.id, sessionReady, loadPrepBank, prepExamId, bankRevision]);

  const trackHistory = useMemo(
    () => examPrepHistory.filter(attempt => getExamTrack(attempt.quiz?.track).id === prepExamId),
    [examPrepHistory, prepExamId]
  );
  const dashboardProgress = useMemo(() => {
    const matchesExam = run => getExamTrack(run.examId).id === prepExamId;
    const runsById = new Map(studyProgress.topicRuns?.map(run => [run.id, run]));
    const matchesDaily = run => matchesExam(run.examId ? run : runsById.get(run.id) || run);
    return {
      ...studyProgress,
      weekly: weeklyScores(studyProgress, prepExamId),
      dailyRuns: studyProgress.dailyRuns?.filter(matchesDaily),
      topicRuns: studyProgress.topicRuns?.filter(matchesExam),
      review: Object.fromEntries(Object.entries(studyProgress.review).filter(([, entry]) => {
        const question = entry.question;
        const examId = question?.examId || (question?.subjectId?.startsWith('ssc_') ? 'ssc_chsl' : 'gate_cs');
        return examId === prepExamId;
      }))
    };
  }, [studyProgress, prepExamId]);
  const trackPracticeActivity = useMemo(() => {
    const localRuns = new Map(studyProgress.topicRuns?.map(run => [run.id, run]));
    return practiceActivity.filter(run => getExamTrack(run.examId || localRuns.get(run.id)?.examId).id === prepExamId);
  }, [practiceActivity, studyProgress.topicRuns, prepExamId]);
  const prepPerformance = useMemo(() => buildPrepPerformance(trackHistory, {
    ...dashboardProgress,
    papers: studyProgress.papers?.filter(paper => getExamTrack(paper.examId).id === prepExamId),
  }, latestResult, prepQuestions), [trackHistory, dashboardProgress, studyProgress.papers, latestResult, prepQuestions, prepExamId]);

  useEffect(() => {
    if (!currentUser || !sessionReady || loadedExamAccount !== accountKey) return;
    let active = true;

    async function syncActivity() {
      try {
        const { activity } = await fetchPracticeActivity();
        if (!active) return;
        setPracticeActivity(activity);
        const missing = practiceRunsToSync(activity, studyProgress);
        if (!missing.length) return;
        await Promise.allSettled(missing.map(savePracticeActivity));
        if (!active) return;
        const refreshed = await fetchPracticeActivity();
        if (active) setPracticeActivity(refreshed.activity);
      } catch {
        // The dashboard can still show the attempts saved in this browser.
      }
    }

    syncActivity();
    window.addEventListener('online', syncActivity);
    return () => { active = false; window.removeEventListener('online', syncActivity); };
  }, [currentUser?.id, sessionReady, loadedExamAccount, accountKey, studyProgress.dailyRuns, studyProgress.topicRuns]);

  function saveStudyProgress(progress) {
    studyProgressRef.current = progress;
    setStudyProgress(progress);
    try { localStorage.setItem(studyStorageKey, JSON.stringify(progress)); } catch {}
  }

  function toggleStudyBookmark(question) {
    saveStudyProgress(updateBookmark(studyProgressRef.current, question));
  }

  function recordPrepResult(data, countSubjectPractice) {
    const previous = studyProgressRef.current;
    const completedAt = Date.now();
    const runId = data.quiz.sessionId || globalThis.crypto?.randomUUID?.() || completedAt + '-' + Math.random().toString(36).slice(2);
    const result = { ...data, topicRunId: runId, topicCompletedAt: completedAt };
    const { progress, recovered, attemptedCount, correctCount } = recordStudyResult(previous, result, countSubjectPractice, completedAt);
    const week = data.quiz.weeklyChallenge?.week;
    const examId = getExamTrack(data.quiz.track).id;
    const weekly = weeklyScores(previous, examId);
    const sameExamAttempts = examPrepHistory.filter(attempt => getExamTrack(attempt.quiz?.track).id === examId);
    const earlierBest = week ? previousWeeklyBest(week, weekly, sameExamAttempts) : null;
    const thisWeekBest = week ? Math.max(weekly[week] ?? -1, ...sameExamAttempts
      .filter(attempt => attempt.quiz?.weeklyChallenge?.week === week)
      .map(attempt => Number(attempt.overall_percentage) || 0)) : -1;
    const best = Math.max(earlierBest ?? -1, thisWeekBest);
    const summary = summarizePaper(result, runId, completedAt);
    const paper = summary && { ...summary, examId };
    const last = latestResult && summarizePaper(latestResult, latestResult.quiz?.sessionId || latestResult.topicRunId || 'legacy-latest', latestResult.topicCompletedAt || 0);
    const papers = previous.papers?.length ? previous.papers : last ? [{ ...last, examId: getExamTrack(latestResult.quiz?.track).id }] : [];
    saveStudyProgress({
      ...progress,
      papers: paper ? [paper, ...papers.filter(item => getExamTrack(item.examId).id === examId && item.id !== paper.id).slice(0, 1),
        ...papers.filter(item => getExamTrack(item.examId).id !== examId)] : papers,
      dailyRuns: recordDailyActivity(previous, result.quiz, runId, attemptedCount, correctCount, completedAt, result.userAnswers)
    });
    return { ...result, studyFeedback: { recovered, previousBest: best >= 0 ? best : null } };
  }

  // Handle browser back/forward buttons
  useEffect(() => {
    function handlePopState() {
      const mode = pageMode();
      if (['examprep', 'exam', 'quick-practice', 'analytics', 'profile'].includes(mode)) {
        const route = prepRouteContext();
        setPrepExamId(route?.examId || 'gate_cs');
        setPrepSection(route?.section || 'overview');
      }
      setRouteLocation(readRouteLocation());
      setViewMode(mode);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    let workspaceId = 'ws_default';
    let pins = [];
    try {
      workspaceId = localStorage.getItem('edumind_active_workspace_id_' + accountKey) || workspaceId;
      const stored = JSON.parse(localStorage.getItem('edumind_pinned_workspaces_' + accountKey));
      if (Array.isArray(stored)) pins = stored;
    } catch {}
    setActiveWorkspaceId(workspaceId);
    setPinnedIds(pins);
    setLoadedWorkspaceAccount(accountKey);
  }, [currentUser?.id, accountKey]);

  useEffect(() => {
    if (!currentUser || loadedWorkspaceAccount !== accountKey) return;
    let active = true;
    loadWorkspaces(() => active && accountRef.current === accountKey);
    return () => { active = false; };
  }, [currentUser?.id, loadedWorkspaceAccount, accountKey]);

  useEffect(() => {
    if (!currentUser || loadedWorkspaceAccount !== accountKey) return;
    let active = true;
    setSources([]);
    setSelectedIds([]);
    setStudioExamHistory([]);
    setPreviewSource(null);
    loadWorkspaceData(activeWorkspaceId, () => active && workspaceIsCurrent());

    try {
      localStorage.setItem('edumind_active_workspace_id_' + accountKey, activeWorkspaceId);
      const saved = localStorage.getItem('edumind_recent_quizzes_' + accountKey + '_' + activeWorkspaceId);
      setRecentQuizzes(saved ? JSON.parse(saved).filter(quiz => !quiz.isMock) : []);
    } catch {
      setRecentQuizzes([]);
    }
    return () => { active = false; };
  }, [activeWorkspaceId, currentUser?.id, accountKey, loadedWorkspaceAccount]);

  function updateRecentQuizzes(next) {
    setRecentQuizzes(next);
    try {
      const key = 'edumind_recent_quizzes_' + accountKey + '_' + activeWorkspaceId;
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }

  async function loadWorkspaces(isActive) {
    try {
      const res = await fetchWorkspaces();
      if (!isActive()) return;
      if (res.workspaces && res.workspaces.length > 0) {
        setWorkspaces(res.workspaces);
        if (!res.workspaces.some(w => w.id === activeWorkspaceId)) {
          setActiveWorkspaceId(res.workspaces[0].id);
        }
      } else {
        setWorkspaces([]);
      }
    } catch (err) {
      console.warn('Could not load workspaces:', err.message);
    }
  }

  // Exam Prep history is account-wide. A Studio workspace switch must
  // neither refetch it nor replace a newly submitted result with stale data.
  useEffect(() => {
    if (!currentUser || !sessionReady) return;
    let active = true;
    setHistoryError(false);
    fetchExamHistory({ workspaceId: 'ws_gate_prep', category: 'examprep' }).then(({ history }) => {
      if (!active || !Array.isArray(history)) return;
      const ids = new Set(history.map(item => item.id));
      setExamPrepHistory(existing => [...existing.filter(item => !ids.has(item.id)), ...history]
        .sort((a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at)));
    }).catch(() => { if (active) setHistoryError(true); });
    return () => { active = false; };
  }, [currentUser?.id, sessionReady, historyRevision]);

  async function loadWorkspaceData(wsId, isActive) {
    setLoadingSources(true);
    await Promise.all([
      fetchSources(wsId).then(({ sources = [] }) => {
        if (!isActive()) return;
        const ids = new Set(sources.map(source => source.id));
        setSources(current => [...current.filter(item => !ids.has(item.id)), ...sources]);
        setSelectedIds(current => [...new Set([...current, ...ids])]);
      }).catch(err => console.warn('Source list unavailable:', err.message))
        .finally(() => { if (isActive()) setLoadingSources(false); }),
      fetchExamHistory({ workspaceId: wsId, category: 'studio' }).then(({ history = [] }) => {
        if (isActive()) setStudioExamHistory(history);
      }).catch(err => console.warn('Studio history unavailable:', err.message))
    ]);
  }

  function handleTogglePin(wsId, e) {
    if (e) e.stopPropagation();
    setPinnedIds((prev) => {
      const next = prev.includes(wsId) ? prev.filter((id) => id !== wsId) : [...prev, wsId];
      try {
        localStorage.setItem('edumind_pinned_workspaces_' + accountKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  async function handleUpdateWorkspaceName(id, newName) {
    try {
      await updateWorkspace(id, { name: newName });
      setWorkspaces(prev => prev.map(w => w.id === id ? { ...w, name: newName } : w));
    } catch (err) {
      alert('Failed to update workspace name: ' + err.message);
    }
  }

  async function handleCreateWorkspace(data) {
    const userId = currentUser?.id;
    const res = await createWorkspace(data);
    if (res.workspace && accountRef.current === userId) {
      setWorkspaces(prev => [...prev, res.workspace]);
      setActiveWorkspaceId(res.workspace.id);
    }
  }

  async function handleDeleteWorkspace(id, e) {
    if (e) e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this workspace and all its data?')) return;
    try {
      await deleteWorkspace(id);
      const remaining = workspaces.filter(w => w.id !== id);
      setWorkspaces(remaining);
      if (activeWorkspaceId === id) {
        if (remaining.length > 0) {
          setActiveWorkspaceId(remaining[0].id);
        } else {
          try {
            const res = await createWorkspace({ name: 'General Study Workspace', color: 'indigo' });
            if (res.workspace) {
              setWorkspaces([res.workspace]);
              setActiveWorkspaceId(res.workspace.id);
            } else {
              setActiveWorkspaceId('ws_default');
            }
          } catch {
            setActiveWorkspaceId('ws_default');
          }
        }
      }
    } catch (err) {
      alert(err.message || 'Failed to delete workspace');
    }
  }

  async function handleUploadFiles(fileList) {
    if (!requireLogin()) return;
    try {
      setUploading(true);
      const res = await uploadFiles(fileList, activeWorkspaceId);
      if (res.files && workspaceIsCurrent()) {
        setSources((prev) => [...res.files, ...prev]);
        setSelectedIds((prev) => [...res.files.map((f) => f.id), ...prev]);
      }
    } catch (err) {
      if (workspaceIsCurrent()) alert(`Upload failed: ${err.message}`);
    } finally {
      if (accountRef.current === currentUser.id) setUploading(false);
    }
  }

  async function handleCreateNote({ title, content }) {
    const res = await createNote({ title, content, workspaceId: activeWorkspaceId });
    if (res.note && workspaceIsCurrent()) {
      setSources((prev) => [res.note, ...prev]);
      setSelectedIds((prev) => [res.note.id, ...prev]);
    }
  }

  async function handleDeleteSource(source) {
    if (!window.confirm(`Are you sure you want to delete "${source.original_name}"?`)) return;
    try {
      await deleteSource(source.id);
      setSources((prev) => prev.filter((s) => s.id !== source.id));
      setSelectedIds((prev) => prev.filter((id) => id !== source.id));
    } catch (err) {
      alert(`Delete failed: ${err.message}`);
    }
  }

  function handleToggleSelect(sourceId) {
    setSelectedIds((prev) =>
      prev.includes(sourceId) ? prev.filter((id) => id !== sourceId) : [...prev, sourceId]
    );
  }

  function handleSelectAll() {
    setSelectedIds(sources.map((s) => s.id));
  }

  function handleClearSelection() {
    setSelectedIds([]);
  }

  async function handleGenerateQuiz({ difficulty, questionCount }) {
    if (!currentUser) {
      setLoginPromptMessage('Please sign in or register to generate CBT assessments.');
      setIsLoginModalOpen(true);
      return;
    }

    try {
      setGeneratingQuiz(true);
      const res = await generateQuiz({
        sourceIds: selectedIds,
        difficulty,
        questionCount,
        workspaceId: activeWorkspaceId
      });

      if (res.quiz && accountRef.current === currentUser.id) {
        const key = 'edumind_recent_quizzes_' + accountKey + '_' + activeWorkspaceId;
        let previous = recentQuizzes;
        try {
          const cached = JSON.parse(localStorage.getItem(key));
          if (Array.isArray(cached)) previous = cached.filter(quiz => !quiz.isMock);
        } catch {}
        const updated = [res.quiz, ...previous];
        if (workspaceIsCurrent()) updateRecentQuizzes(updated);
        else {
          try { localStorage.setItem(key, JSON.stringify(updated)); } catch {}
        }
      }
    } catch (err) {
      if (workspaceIsCurrent()) alert(`Quiz generation failed: ${err.message}`);
    } finally {
      if (accountRef.current === currentUser.id) setGeneratingQuiz(false);
    }
  }

  // Launch CBT Exam
  function handleLaunchExam(quiz, origin) {
    if (quiz?.isMock) {
      alert('This was an offline demo. Generate a new assessment from your study sources.');
      return;
    }
    const detectedOrigin = origin || (
      isExamPrepTrack(quiz?.track) || quiz?.subjectId || (quiz?.quizTitle && quiz.quizTitle.toLowerCase().includes('gate'))
        ? 'examprep'
        : 'studio'
    );
    if (!quiz?.questions?.length) return;
    if (activeQuiz && !window.confirm('Start a new exam and discard your unfinished attempt?')) return;
    const duration = Math.max(1, Math.round((Number(quiz.timeLimitMinutes) || quiz.questions.length) * 60));
    const sessionId = globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
    const session = {
      ...quiz, sessionId, deadline: Date.now() + duration * 1000,
      sessionOrigin: detectedOrigin, sessionWorkspaceId: activeWorkspaceId
    };
    try {
      localStorage.setItem(quizStorageKey, JSON.stringify(session));
    } catch {
      alert('This browser could not save the exam. Free up storage or enable site data, then try again.');
      return;
    }
    try {
      if (activeQuiz) removeDraft(activeQuiz);
      localStorage.setItem(originStorageKey, detectedOrigin);
    } catch {}
    const examId = detectedOrigin === 'examprep' ? getExamTrack(quiz.track).id : prepExamId;
    if (detectedOrigin === 'examprep') setPrepExamId(examId);
    setActiveQuiz(session);
    navigateTo('/exam', 'exam', false, returnEntry(examId));
  }

  function removeDraft(quiz) {
    localStorage.removeItem('edumind_cbt_session_' + accountKey + '_' + (quiz.sessionId || quiz.generatedAt || 'active'));
  }

  function getExamOrigin(quiz) {
    if (quiz?.sessionOrigin) return quiz.sessionOrigin;
    try { return localStorage.getItem(originStorageKey) || 'studio'; }
    catch { return 'studio'; }
  }

  function showPrepResult(data, remember = false) {
    const examId = getExamTrack(data.quiz?.track).id;
    setPrepExamId(examId);
    if (remember) rememberPrepResult(data);
    return openSnapshot('analytics', data, 'examprep', examId);
  }

  function rememberPrepResult(data) {
    const examId = getExamTrack(data.quiz?.track).id;
    setLatestResults(previous => ({ ...previous, [examId]: data }));
    try { localStorage.setItem(resultKeyFor(examId), JSON.stringify(data)); } catch {}
  }

  function handleStartPractice(questions, quizTitle = 'Quick Practice', study) {
    if (!questions.length) return;
    openSnapshot('quick-practice', { quizTitle, track: prepExamId, practice: true, study,
      questions: questions.map((question, index) => ({
        ...question, dbQuestionId: question.dbQuestionId ?? (typeof question.id === 'string' ? question.id : undefined), id: index + 1
      })) }, 'examprep', prepExamId);
  }

  function attemptResult(attempt) {
    return {
      quiz: attempt.quiz,
      userAnswers: attempt.userAnswers,
      questionTimes: attempt.questionTimes,
      timeTakenSeconds: attempt.time_taken_seconds,
      timedOut: attempt.quiz?.timedOut,
      studyFeedback: attempt.quiz?.weeklyChallenge?.week ? {
        previousBest: previousWeeklyBest(attempt.quiz.weeklyChallenge.week, weeklyScores(studyProgress, getExamTrack(attempt.quiz.track).id),
          examPrepHistory.filter(item => getExamTrack(item.quiz?.track).id === getExamTrack(attempt.quiz.track).id))
      } : undefined
    };
  }

  const recentMock = trackHistory.find(item => item.quiz?.questions?.length);
  const mostRecentPrepResult = recentMock && (!latestResult || Date.parse(recentMock.submitted_at) > (latestResult.topicCompletedAt || 0))
    ? attemptResult(recentMock) : latestResult;

  function getMistakes(data) {
    if (!data?.quiz?.questions?.length) return [];
    return calculateScore(data.quiz.questions, data.userAnswers).reviewBreakdown
      .flatMap((item, index) => item.isCorrect ? [] : [data.quiz.questions[index]]);
  }

  function reviewMistakes(data) {
    const questions = getMistakes(data);
    handleStartPractice(questions, 'Review Mistakes', { retryKeys: questions.map(studyQuestionKey) });
  }

  function resumeExam() {
    const examId = getExamOrigin(activeQuiz) === 'examprep' ? getExamTrack(activeQuiz.track).id : prepExamId;
    navigateTo('/exam', 'exam', false, returnEntry(examId));
  }

  function handleDeleteRecentQuiz(index) {
    updateRecentQuizzes(recentQuizzes.filter((_, idx) => idx !== index));
  }

  async function handleExamSubmit(submissionData, background = false) {
    const { quiz, timedOut } = submissionData;
    const targetCategory = getExamOrigin(quiz);
    const isExamPrep = targetCategory === 'examprep';
    const targetWorkspaceId = isExamPrep ? 'ws_gate_prep' : quiz.sessionWorkspaceId || activeWorkspaceId;
    let data = { ...submissionData, quiz: { ...quiz, timedOut } };
    let snapshotId;

    try {
      removeDraft(quiz);
      const stored = JSON.parse(localStorage.getItem(quizStorageKey));
      if (stored?.sessionId === quiz.sessionId) localStorage.removeItem(quizStorageKey);
    } catch {}
    setActiveQuiz(previous => previous?.sessionId === quiz.sessionId ? null : previous);
    if (isExamPrep) {
      data = recordPrepResult(data, !currentUser);
      if (background) rememberPrepResult(data);
      else snapshotId = showPrepResult(data, true);
    } else if (!background) {
      snapshotId = openSnapshot('analytics', data, 'studio', prepExamId);
    }
    if (!currentUser) return;

    const stats = calculateScore(quiz.questions, data.userAnswers, data.questionTimes);
    try {
      const { attemptId } = await saveExamAttempt({
        workspaceId: targetWorkspaceId,
        category: targetCategory,
        quiz: data.quiz,
        userAnswers: submissionData.userAnswers,
        questionTimes: submissionData.questionTimes,
        timeTakenSeconds: submissionData.timeTakenSeconds
      });

      if (accountRef.current !== currentUser.id) return;
      const attempt = {
        id: attemptId,
        workspace_id: targetWorkspaceId,
        user_id: currentUser.id,
        candidate_id: currentUser.candidateId,
        user_email: currentUser.email,
        user_name: currentUser.name,
        quiz_id: submissionData.quiz.id || attemptId,
        quiz_title: submissionData.quiz.quizTitle || 'Practice Assessment',
        difficulty: submissionData.quiz.difficulty || 'Medium',
        total_questions: stats.totalQuestions,
        attempted_count: stats.attemptedCount,
        correct_count: stats.correctCount,
        incorrect_count: stats.incorrectCount,
        accuracy_percentage: stats.accuracyPercentage,
        overall_percentage: stats.overallPercentage,
        time_taken_seconds: submissionData.timeTakenSeconds,
        submitted_at: new Date().toISOString(),
        category: targetCategory,
        quiz: data.quiz,
        userAnswers: submissionData.userAnswers,
        questionTimes: submissionData.questionTimes
      };
      if (!isExamPrep && workspaceRef.current !== targetWorkspaceId) return;
      const updateHistory = isExamPrep ? setExamPrepHistory : setStudioExamHistory;
      updateHistory(history => [attempt, ...history.filter(item => item.id !== attempt.id)]);
    } catch (err) {
      console.warn('Failed to persist exam attempt:', err.message);
      if (accountRef.current !== currentUser.id) return;
      const failed = { ...data, saveFailed: true };
      if (snapshotId) {
        const snapshot = readRouteSnapshot(accountKey, snapshotId);
        if (snapshot) {
          saveRouteSnapshot(accountKey, snapshotId, { ...snapshot, data: failed });
          setSnapshotRevision(value => value + 1);
        }
      }
      if (isExamPrep) {
        const examId = getExamTrack(quiz.track).id;
        const storageKey = resultKeyFor(examId);
        try {
          const saved = JSON.parse(localStorage.getItem(storageKey));
          if (saved?.quiz?.sessionId === quiz.sessionId) localStorage.setItem(storageKey, JSON.stringify(failed));
        } catch {}
        setLatestResults(previous => previous[examId] === data ? { ...previous, [examId]: failed } : previous);
      }
    }
  }

  function navigateTo(path, mode, replace = false, entry = {}) {
    if (readRouteLocation().path !== path || entry.snapshotId) {
      if (replace) window.history.replaceState(entry, '', path);
      else window.history.pushState(entry, '', path);
      window.scrollTo(0, 0);
    }
    setRouteLocation(readRouteLocation());
    setViewMode(mode);
  }

  function returnEntry(examId = prepExamId) {
    return { canGoBack: true, prep: { examId, section: prepSection } };
  }

  function openSnapshot(mode, data, origin, examId) {
    const snapshotId = globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
    saveRouteSnapshot(accountKey, snapshotId, { mode, data, origin });
    const replace = mode === 'analytics' && ['exam', 'quick-practice'].includes(viewMode);
    const entry = { ...returnEntry(examId), snapshotId, canGoBack: !replace || Boolean(routeLocation.entry.canGoBack) };
    navigateTo(mode === 'analytics' ? '/results' : '/practice-session', mode, replace, entry);
    return snapshotId;
  }

  function openExamPrep(section = 'overview', examId = prepExamId, search = '') {
    setPrepExamId(examId);
    setPrepSection(section);
    navigateTo(examPrepPath(examId, section) + search, 'examprep');
  }

  function openProfile() {
    navigateTo(profilePath, 'profile', false, returnEntry());
  }

  function leaveProfile() {
    if (routeLocation.entry.canGoBack) window.history.back();
    else openExamPrep('overview', profileExamTrack(currentUser?.targetExam)?.id || prepExamId);
  }

  function openLanding() {
    navigateTo('/', 'landing');
  }

  function openStudio() {
    navigateTo(studioPath, 'studio');
  }

  function handleReturnToStudio(origin = examOrigin, examId = prepExamId) {
    if (routeLocation.entry.canGoBack) {
      window.history.back();
      return;
    }
    const destination = origin === 'examprep' ? 'examprep' : 'studio';
    if (destination === 'examprep') setPrepExamId(examId);
    const path = destination === 'examprep' ? examPrepPath(examId, prepSection) : studioPath;
    navigateTo(path, destination, true);
  }

  function handleRetakeExam() {
    const quiz = examResultData?.quiz;
    if (!quiz) return;
    if (quiz.practice) handleStartPractice(quiz.questions, quiz.quizTitle);
    else handleLaunchExam(quiz, examOrigin);
  }

  function handleReviewPastAttempt(attempt) {
    const origin = attempt.category || (isExamPrepTrack(attempt.quiz?.track) ? 'examprep' : 'studio');
    if (origin === 'examprep') {
      showPrepResult(attemptResult(attempt));
    } else {
      openSnapshot('analytics', attemptResult(attempt), origin, prepExamId);
    }
  }

  function handleRetakePastAttempt(attempt) {
    const origin = attempt.category || (isExamPrepTrack(attempt.quiz?.track) ? 'examprep' : 'studio');
    handleLaunchExam(attempt.quiz, origin);
  }

  async function handleDeletePastAttempt(id) {
    if (!window.confirm('Delete this exam attempt record?')) return;
    try {
      await deleteExamAttempt(id);
      setStudioExamHistory(prev => prev.filter(a => a.id !== id));
      setExamPrepHistory(prev => prev.filter(a => a.id !== id));
    } catch (err) {
      alert('Failed to delete attempt: ' + err.message);
    }
  }

  async function handleLoginUser(userData) {
    if (accountRef.current && accountRef.current !== userData.id) resetPrivateState();
    accountRef.current = userData.id;
    setSessionReady(true);
    setCurrentUser(userData);
    setIsLoginModalOpen(false);
    setLoginPromptMessage('');
    notifySessionChange();
    if (supportLogin.current) {
      supportLogin.current = false;
      if (viewMode === 'landing') return;
    }
    if (['admin', 'studio', 'profile', 'exam', 'quick-practice', 'analytics'].includes(viewMode)) return;
    const requestedExam = examPrepRoute(window.location.pathname.toLowerCase());
    if (viewMode === 'examprep' && requestedExam && (requestedExam.section !== 'overview' || requestedExam.examId !== 'gate_cs')) return;
    if (userData.targetExam && !profileExamTrack(userData.targetExam) && !catalogRevision) {
      try { await loadExamTracks(); } catch (error) { console.warn(error.message); }
      if (accountRef.current !== userData.id) return;
    }
    openExamPrep('overview', profileExamTrack(userData.targetExam)?.id || 'gate_cs');
  }

  function requireLogin() {
    if (currentUser) return true;
    setLoginPromptMessage('Please sign in to use your study workspace.');
    setIsLoginModalOpen(true);
    return false;
  }

  async function handleLogoutUser() {
    await authLogout();
    resetPrivateState();
    openLanding();
    notifySessionChange();
  }

  function resetPrivateState() {
    accountRef.current = null;
    setCurrentUser(null);
    const privatePrefixes = ['edumind_recent_quizzes_' + accountKey + '_', 'edumind_cbt_session_' + accountKey + '_', customResultPrefix];
    try {
      for (const key of Object.keys(localStorage)) {
        if (key === quizStorageKey || key === originStorageKey || key === resultStorageKey || key === sscResultStorageKey || privatePrefixes.some(prefix => key.startsWith(prefix))) {
          localStorage.removeItem(key);
        }
      }
    } catch { /* Storage can be unavailable in private browsing. */ }
    // Clear all in-memory user data immediately so that nothing persists in the UI
    setSources([]);
    setSelectedIds([]);
    setStudioExamHistory([]);
    setExamPrepHistory([]);
    setPracticeActivity([]);
    setQuestionBanks({});
    setUploading(false);
    setGeneratingQuiz(false);
    setRecentQuizzes([]);
    setActiveWorkspaceId('ws_default');
    setWorkspaces([]);
    setPinnedIds([]);
    setLoadedWorkspaceAccount(null);
    setLoadedExamAccount(null);
    setIsWorkspaceModalOpen(false);
    setIsHistoryModalOpen(false);
    setIsNoteModalOpen(false);
    setPreviewSource(null);
    setActiveQuiz(null);
    clearRouteSnapshots(accountKey);
    setLatestResults({});
    studyProgressRef.current = emptyStudyProgress;
    setStudyProgress(emptyStudyProgress);
    setLoadingSources(false);
  }

  const activeWorkspace = workspaces.find(w => w.id === activeWorkspaceId) || workspaces[0] || {
    id: 'ws_default',
    name: 'General Study Workspace',
    color: 'indigo'
  };

  useEffect(() => {
    let active = true;
    function refreshSession(event) {
      if (event.type === 'storage' && event.key !== 'edumind_session_changed') return;
      authSession().then(user => {
        if (!active || (user?.id === currentUser?.id && user?.role === currentUser?.role
          && user?.targetExam === currentUser?.targetExam && user?.name === currentUser?.name)) return;
        const accountChanged = user?.id !== currentUser?.id;
        if (currentUser?.id && accountChanged) resetPrivateState();
        accountRef.current = user?.id || null;
        setCurrentUser(user);
        if (user && accountChanged && pageMode() === 'examprep') {
          openExamPrep('overview', profileExamTrack(user.targetExam)?.id || 'gate_cs');
        }
      }).catch(err => console.warn(err.message));
    }
    window.addEventListener('storage', refreshSession);
    window.addEventListener('focus', refreshSession);
    return () => {
      active = false;
      window.removeEventListener('storage', refreshSession);
      window.removeEventListener('focus', refreshSession);
    };
  }, [currentUser?.id, currentUser?.role, currentUser?.name, currentUser?.targetExam, accountKey, quizStorageKey, originStorageKey]);

  useEffect(() => {
    if (!currentUser || !sessionReady || loadedExamAccount !== accountKey || viewMode === 'exam' || !activeQuiz?.deadline || getExamOrigin(activeQuiz) !== 'examprep') return;

    function submitExpiredExam() {
      if (Date.now() < activeQuiz.deadline) return;
      let saved = {};
      try {
        const stored = JSON.parse(localStorage.getItem(quizStorageKey));
        if (stored?.sessionId !== activeQuiz.sessionId) return;
        saved = JSON.parse(localStorage.getItem('edumind_cbt_session_' + accountKey + '_' + activeQuiz.sessionId)) || {};
      } catch {}
      const duration = Math.max(1, Math.round((Number(activeQuiz.timeLimitMinutes) || activeQuiz.questions.length) * 60));
      handleExamSubmit({
        quiz: activeQuiz, userAnswers: saved.userAnswers || {}, questionTimes: saved.questionTimes || {},
        timeTakenSeconds: duration, timedOut: true
      }, true);
    }

    const timer = window.setInterval(submitExpiredExam, 1000);
    return () => window.clearInterval(timer);
  }, [sessionReady, loadedExamAccount, accountKey, viewMode, activeQuiz, quizStorageKey]);

  function withStudyTaskAlerts(page) {
    return (
      <>
        {page}
        <StudyTaskAlerts alerts={studyTasks.alerts} dismissAlert={studyTasks.dismissAlert} />
      </>
    );
  }

  function routeMessage(title, message, label, onClick) {
    return <main className="grid min-h-dvh place-items-center bg-cream-100 p-5 text-teal-900">
      <section className="w-full max-w-md space-y-3 rounded-2xl border border-sand-300 bg-white p-6">
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="text-sm text-slate-300">{message}</p>
        <button type="button" onClick={onClick} className="min-h-10 rounded-lg bg-teal-800 px-3 text-sm font-semibold text-white">{label}</button>
      </section>
    </main>;
  }

  if (viewMode === 'not-found') {
    if (!catalogRevision && window.location.pathname.startsWith('/examprep/exam_')) {
      return <main className="grid min-h-dvh place-items-center bg-cream-100 text-teal-900" role="status">Loading exam dashboard…</main>;
    }
    return routeMessage('Page not found', 'This address doesn’t match an EduMind page.', 'Back to home', openLanding);
  }

  if (currentUser?.role === 'student' && !currentUser.mobileNumber) {
    return <CandidateMobileForm key={currentUser.id} onSaved={setCurrentUser} onSignOut={handleLogoutUser} />;
  }

  if (viewMode === 'landing') {
    const examTrack = profileExamTrack(currentUser?.targetExam) || getExamTrack('gate_cs');
    return withStudyTaskAlerts(
      <>
        <LandingPage currentUser={currentUser} examTrack={examTrack}
          onOpenExam={(section = 'overview') => openExamPrep(section, examTrack.id)}
          onOpenStudio={openStudio}
          onOpenProfile={openProfile}
          onOpenAdmin={() => navigateTo('/admin', 'admin')}
          onSupportSignIn={() => {
            supportLogin.current = true;
            setIsLoginModalOpen(true);
          }}
          onSignIn={() => {
            supportLogin.current = false;
            setLoginPromptMessage('');
            setIsLoginModalOpen(true);
          }} />
        <LoginModal isOpen={isLoginModalOpen}
          onClose={() => {
            supportLogin.current = false;
            setIsLoginModalOpen(false);
          }}
          currentUser={currentUser}
          onLogin={handleLoginUser}
          onLogout={handleLogoutUser} />
      </>
    );
  }

  if (!sessionReady) {
    return <main className="p-6 text-sm" aria-busy="true">Loading EduMind AI…</main>;
  }

  if (!currentUser && viewMode !== 'admin') {
    const title = viewMode === 'studio' ? 'AI Studio' : viewMode === 'profile' ? 'your profile' : 'Exam Prep';
    return (
      <>
        <DashboardAccessGate title={title} onHome={openLanding} onSignIn={() => setIsLoginModalOpen(true)} />
        <LoginModal isOpen={isLoginModalOpen} onClose={() => setIsLoginModalOpen(false)}
          currentUser={currentUser} onLogin={handleLoginUser} />
      </>
    );
  }

  if (currentUser && viewMode !== 'admin' && (loadedExamAccount !== accountKey || loadedWorkspaceAccount !== accountKey)) {
    return <main className="p-6 text-sm" aria-busy="true">Loading your dashboard…</main>;
  }

  // Route 1: The CBT Exam View (Standalone Tab or mode)
  if (viewMode === 'exam') {
    if (loadedExamAccount !== accountKey) return <main className="p-6 text-sm" aria-busy="true">Restoring exam…</main>;
    return withStudyTaskAlerts(
      <ExamView
        key={activeQuiz?.sessionId || activeQuiz?.generatedAt || 'empty'}
        quiz={activeQuiz}
        accountKey={accountKey}
        bookmarked={studyProgress.review}
        onToggleBookmark={getExamOrigin(activeQuiz) === 'examprep' ? question =>
          toggleStudyBookmark({ ...question, examId: getExamTrack(activeQuiz?.track).id }) : undefined}
        onSubmitExam={handleExamSubmit}
        onExit={() => handleReturnToStudio(getExamOrigin(activeQuiz), getExamTrack(activeQuiz?.track).id)}
      />
    );
  }

  if (viewMode === 'quick-practice' && practiceQuiz) {
    return withStudyTaskAlerts(<QuickPracticeView key={routeLocation.entry.snapshotId} quiz={practiceQuiz}
      initialDraft={routeSnapshot.draft} onSaveDraft={draft => {
        saveRouteSnapshot(accountKey, routeLocation.entry.snapshotId, { ...routeSnapshot, draft });
      }} onExit={() => handleReturnToStudio('examprep')}
      bookmarked={studyProgress.review} onToggleBookmark={question =>
        toggleStudyBookmark({ ...question, examId: getExamTrack(practiceQuiz.track).id })}
      onFinish={data => showPrepResult(recordPrepResult(data, true), true)} />);
  }

  // Route 2: The Analytics & Review Dashboard
  if (viewMode === 'analytics' && examResultData) {
    return withStudyTaskAlerts(
      <AnalyticsView
        quiz={examResultData.quiz}
        userAnswers={examResultData.userAnswers}
        questionTimes={examResultData.questionTimes}
        timeTakenSeconds={examResultData.timeTakenSeconds}
        saveFailed={examResultData.saveFailed}
        onReturnToStudio={() => handleReturnToStudio()}
        onRetakeExam={handleRetakeExam}
        timedOut={examResultData.timedOut}
        studyFeedback={examResultData.studyFeedback}
        prepPerformance={showPrepAnalytics ? prepPerformance : undefined}
        bookmarked={studyProgress.review}
        onToggleBookmark={examOrigin === 'examprep' ? toggleStudyBookmark : undefined}
        onReviewMistakes={examOrigin === 'examprep' && getMistakes(examResultData).length ? () => reviewMistakes(examResultData) : undefined}
      />
    );
  }

  if (viewMode === 'analytics' || viewMode === 'quick-practice') {
    const missingResult = viewMode === 'analytics';
    return routeMessage(missingResult ? 'Result unavailable' : 'Practice session unavailable',
      missingResult ? 'Open a saved result from Exam Prep or your Studio history.' : 'Open Exam Prep to start a new practice session.',
      'Open Exam Prep', () => openExamPrep('overview', profileExamTrack(currentUser.targetExam)?.id || prepExamId));
  }

  if (viewMode === 'profile') {
    return withStudyTaskAlerts(
      <>
        <StudentProfileDashboard key={accountKey} student={currentUser} progress={studyProgress} activityNow={activityNow}
          onBack={leaveProfile} onSignOut={handleLogoutUser}
          onUpdated={user => { if (accountRef.current === user.id) setCurrentUser(user); }}
          onOpenExam={examId => { if (accountRef.current === accountKey) openExamPrep('overview', examId); }}
          onSignIn={() => { setLoginPromptMessage(''); setIsLoginModalOpen(true); }} />
        <LoginModal isOpen={isLoginModalOpen} onClose={() => setIsLoginModalOpen(false)}
          currentUser={currentUser} onLogin={handleLoginUser} onLogout={handleLogoutUser}
          loginPromptMessage={loginPromptMessage} />
      </>
    );
  }

  // Route 3: The Dedicated Exam Prep Dashboard & AI Concept Tutor
  if (viewMode === 'examprep') {
    if (!catalogRevision) return <main aria-busy="true" className="p-6 text-sm">Loading exam dashboard…</main>;
    const status = examDashboardStatus(prepExamId);
    if (currentUser.role !== 'admin' && status !== 'visible') {
      const exam = getExamTrack(prepExamId);
      return routeMessage(status === 'coming-soon' ? 'Coming soon' : 'Dashboard unavailable',
        status === 'coming-soon' ? exam.name + ' is being prepared. You can choose another exam in My Profile.'
          : 'Choose an available exam in My Profile to continue.', 'Open My Profile', openProfile);
    }
    return withStudyTaskAlerts(
      <AdminPasswordConfirmation key={accountKey} account={currentUser}>
        <ExamPrepDashboard
          exam={getExamTrack(prepExamId)}
          key={accountKey + prepExamId}
          currentUser={currentUser}
          studyStreak={studyStreak}
          examHistory={trackHistory}
          practiceActivity={trackPracticeActivity}
          section={prepSection}
          librarySearch={routeLocation.search}
          onSectionChange={openExamPrep}
          historyError={historyError}
          onRetryHistory={() => setHistoryRevision(value => value + 1)}
          onRetryBank={() => {
            setQuestionBanks(banks => ({ ...banks, [prepExamId]: undefined }));
            setBankRevision(value => value + 1);
          }}
          onOpenAccount={openProfile}
          onLaunchExam={(quiz) => handleLaunchExam(quiz, 'examprep')}
          onReviewAttempt={handleReviewPastAttempt}
          onStartPractice={handleStartPractice}
          studyProgress={dashboardProgress}
          prepPerformance={prepPerformance}
          dbQuestions={prepQuestions}
          questionBankStatus={questionBanks[prepExamId] === undefined ? 'loading' : questionBanks[prepExamId] === null ? 'unavailable' : 'ready'}
          studyTasks={studyTasks}
          onToggleBookmark={toggleStudyBookmark}
          onResumeExam={activeQuiz && getExamOrigin(activeQuiz) === 'examprep' && getExamTrack(activeQuiz.track).id === prepExamId ? resumeExam : undefined}
          onOpenLatestResult={mostRecentPrepResult ? () => showPrepResult(mostRecentPrepResult) : undefined}
          onReviewMistakes={getMistakes(mostRecentPrepResult).length ? () => reviewMistakes(mostRecentPrepResult) : undefined}
          onReturnToStudio={openStudio}
          onReturnHome={openLanding}
          onRequireLogin={() => {
            setLoginPromptMessage('Sign in to generate tests, use the AI tutor, and save your progress.');
            setIsLoginModalOpen(true);
          }}
        />
        <LoginModal
          isOpen={isLoginModalOpen}
          onClose={() => {
            setIsLoginModalOpen(false);
            setLoginPromptMessage('');
          }}
          currentUser={currentUser}
          onLogin={handleLoginUser}
          onLogout={handleLogoutUser}
          loginPromptMessage={loginPromptMessage}
        />
      </AdminPasswordConfirmation>
    );
  }

  // Route 4: Institutional Admin Portal (Protected: Only Admin Allowed)
  if (viewMode === 'admin') {
    const isAdmin = currentUser?.role === 'admin';
    if (!isAdmin) {
      return (
        <AdminAccessGate
          currentUser={currentUser}
          onLogin={handleLoginUser}
          onReturnToPrep={() => openExamPrep()}
        />
      );
    }
    return (
      <Suspense fallback={<main className="p-4 text-sm text-slate-300" role="status">Loading Admin…</main>}>
        <AdminPasswordConfirmation key={accountKey} account={currentUser}>
          <AdminPortal
            search={routeLocation.search}
            onNavigate={(exam, section) => navigateTo('/admin?' + new URLSearchParams({ exam, section }), 'admin')}
            currentUser={currentUser}
            onReturnToPrep={() => openExamPrep()}
            onPreviewLibrary={examId => openExamPrep('library', examId)}
            onPreviewDashboard={examId => openExamPrep('overview', examId)}
            onLaunchExam={(quiz) => handleLaunchExam(quiz, 'examprep')}
          />
        </AdminPasswordConfirmation>
      </Suspense>
    );
  }

  const selectedSourcesList = (sources || []).filter((s) => s && (selectedIds || []).includes(s.id));

  // Route 5: Central Studio (3-Panel Layout)
  const studioExamId = profileExamTrack(currentUser?.targetExam)?.id || 'gate_cs';
  return withStudyTaskAlerts(
    <div className="studio-workspace h-dvh flex flex-col overflow-hidden font-sans">
      <DashboardHeader studio onHome={openLanding} user={currentUser} onAccount={openProfile} streak={studyStreak}
        switchPath={examPrepPath(studioExamId)} onSwitch={() => openExamPrep('overview', studioExamId)}
        onSignIn={() => { setLoginPromptMessage(''); setIsLoginModalOpen(true); }} />

      <PanelNavigation
        label="Study Studio panels"
        prefix="studio"
        className="studio-panel-tabs"
        panels={studioPanels}
        activePanel={studioPanel}
        onChange={setStudioPanel}
      />

      <div className="min-h-0 flex-1 flex overflow-hidden px-2 sm:px-3 pb-3 gap-2">
        {/* Left Panel: Workspace List & History Just Above Sources & Notes */}
        <aside aria-label="Studio sources"
          id="studio-sources"
          style={{ '--studio-panel-width': `${leftSidebarWidth}px` }}
          className={`${studioPanel === 'sources' ? 'flex' : 'hidden'} studio-panel min-[1100px]:flex w-full min-[1100px]:w-[min(var(--studio-panel-width),30vw)] shrink-0 h-full rounded-2xl overflow-hidden bg-white border flex-col`}
        >
          <SourcePanel
            workspaces={workspaces}
            activeWorkspace={activeWorkspace}
            activeWorkspaceId={activeWorkspaceId}
            pinnedIds={pinnedIds}
            examHistoryCount={studioExamHistory.length}
            onSelectWorkspace={(id) => setActiveWorkspaceId(id)}
            onTogglePin={handleTogglePin}
            onUpdateWorkspaceName={currentUser && activeWorkspace.user_id === currentUser.id ? handleUpdateWorkspaceName : undefined}
            onOpenWorkspaceModal={() => requireLogin() && setIsWorkspaceModalOpen(true)}
            onDeleteWorkspace={handleDeleteWorkspace}
            onOpenHistoryModal={() => setIsHistoryModalOpen(true)}
            sources={sources}
            selectedIds={selectedIds}
            loading={loadingSources}
            uploading={uploading}
            onUploadFiles={handleUploadFiles}
            onOpenNoteModal={() => requireLogin() && setIsNoteModalOpen(true)}
            onToggleSelect={handleToggleSelect}
            onSelectAll={handleSelectAll}
            onClearSelection={handleClearSelection}
            onDeleteSource={handleDeleteSource}
            onPreviewSource={(src) => setPreviewSource(src)}
          />
        </aside>

        {/* Draggable Resize Handle between Left Sidebar and Main Content */}
        <ResizeHandle
          className="!hidden min-[1100px]:!flex"
          onResize={handleLeftSidebarResize}
          onReset={handleLeftSidebarReset}
          onDragStart={() => setIsResizing(true)}
          onDragEnd={handleLeftSidebarDragEnd}
        />

        {/* Center Panel: Central Chat Hub / Study Workspace */}
        <main aria-label="Studio tutor chat"
          id="studio-chat"
          className={`${studioPanel === 'chat' ? 'flex' : 'hidden'} studio-panel min-[1100px]:flex flex-1 h-full min-w-0 rounded-2xl overflow-hidden bg-white border flex-col ${
            isResizing ? 'transition-none pointer-events-none' : ''
          }`}
        >
          <ChatHub
            key={accountKey + ':' + activeWorkspaceId}
            onRequireLogin={requireLogin}
            selectedSources={selectedSourcesList}
            allSources={sources}
            workspaceId={activeWorkspaceId}
            workspaceName={activeWorkspace.name}
            userId={currentUser?.id}
            onUpdateWorkspaceName={currentUser && activeWorkspace.user_id === currentUser.id ? handleUpdateWorkspaceName : undefined}
            contentWidth={mainContentWidth}
            isResizing={isResizing}
          />
        </main>

        {/* Draggable Resize Handle between Main Content and Right AI Studio */}
        <ResizeHandle
          className="!hidden min-[1100px]:!flex"
          onResize={handleRightSidebarResize}
          onReset={handleRightSidebarReset}
          onDragStart={() => setIsResizing(true)}
          onDragEnd={handleRightSidebarDragEnd}
        />

        {/* Right Panel: The AI Studio & Recent Outputs */}
        <aside aria-label="Studio assessments"
          id="studio-assessments"
          style={{ '--studio-panel-width': `${rightSidebarWidth}px` }}
          className={`${studioPanel === 'assessments' ? 'flex' : 'hidden'} studio-panel min-[1100px]:flex w-full min-[1100px]:w-[min(var(--studio-panel-width),30vw)] shrink-0 h-full rounded-2xl overflow-hidden bg-white border flex-col`}
        >
          <AIStudio
            currentUser={currentUser}
            selectedSources={selectedSourcesList}
            recentQuizzes={recentQuizzes}
            generating={generatingQuiz}
            onGenerateQuiz={handleGenerateQuiz}
            onLaunchExam={(quiz) => handleLaunchExam(quiz, 'studio')}
            onDeleteRecentQuiz={handleDeleteRecentQuiz}
            onRequireLogin={() => {
              setLoginPromptMessage('Please sign in or register to generate CBT assessments.');
              setIsLoginModalOpen(true);
            }}
          />
        </aside>
      </div>

      {/* Note Creation Modal */}
      <NoteModal
        isOpen={isNoteModalOpen}
        onClose={() => setIsNoteModalOpen(false)}
        onNoteCreated={handleCreateNote}
      />

      {/* Source Preview Modal */}
      <SourcePreviewModal
        source={previewSource}
        onClose={() => setPreviewSource(null)}
      />

      {/* Workspace Creation Modal */}
      <WorkspaceModal
        isOpen={isWorkspaceModalOpen}
        onClose={() => setIsWorkspaceModalOpen(false)}
        onCreated={handleCreateWorkspace}
      />

      {/* Exam History Modal */}
      <HistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        history={studioExamHistory}
        activeWorkspace={activeWorkspace}
        currentUser={currentUser}
        onReviewAttempt={handleReviewPastAttempt}
        onRetakeAttempt={handleRetakePastAttempt}
        onDeleteAttempt={handleDeletePastAttempt}
      />

      {/* Candidate Login Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => {
          setIsLoginModalOpen(false);
          setLoginPromptMessage('');
        }}
        currentUser={currentUser}
        onLogin={handleLoginUser}
        onLogout={handleLogoutUser}
        loginPromptMessage={loginPromptMessage}
      />
    </div>
  );
}
