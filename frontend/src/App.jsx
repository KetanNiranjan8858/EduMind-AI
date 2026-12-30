import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import NoteModal from './components/NoteModal';
import SourcePreviewModal from './components/SourcePreviewModal';
import WorkspaceModal from './components/WorkspaceModal';
import HistoryModal from './components/HistoryModal';
import LoginModal from './components/LoginModal';
import CandidateMobileForm from './components/CandidateMobileForm';
import { AdminPasswordConfirmation } from './components/admin/AdminPasswordConfirmation';
import LandingPage from './components/LandingPage';
import SidebarToggle from './components/SidebarToggle';
import DashboardHeader from './components/DashboardHeader';
import DashboardAccessGate from './components/DashboardAccessGate';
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
import { clearPendingDrafts, discardDraft, readDraft, saveDraft } from './utils/examDrafts';
import useStudyTasks from './utils/useStudyTasks';
import { currentQuestionStreak, practiceRunsToSync, recordDailyActivity, restorePracticeDetails } from './utils/dailyActivity';
import useBookmarkSync from './utils/useBookmarkSync';
import { bookmarkExam } from './utils/bookmarks';
import { buildPrepPerformance, summarizePaper } from './utils/prepPerformance';
import { clearRouteSnapshots, readRouteSnapshot, saveRouteSnapshot } from './utils/routeSnapshots';
import { emptyStudyProgress, loadStudyProgress, previousWeeklyBest, recordStudyResult, studyQuestionKey, updateBookmark, weeklyScores } from './utils/studyProgress';

const SourcePanel = lazy(() => import('./components/SourcePanel'));
const ChatHub = lazy(() => import('./components/ChatHub'));
const AIStudio = lazy(() => import('./components/AIStudio'));
const ExamPrepDashboard = lazy(() => import('./components/ExamPrepDashboard'));
const ExamView = lazy(() => import('./components/ExamView'));
const QuickPracticeView = lazy(() => import('./components/examprep/QuickPracticeView'));
const AnalyticsView = lazy(() => import('./components/AnalyticsView'));
const StudentProfileDashboard = lazy(() => import('./components/StudentProfileDashboard'));
const AdminPortal = lazy(() => import('./components/admin/AdminPortal'));

const titles = {
  landing: 'Study and practice', studio: 'AI Studio', admin: 'Admin', profile: 'My profile',
  exam: 'Timed exam', analytics: 'Results', 'quick-practice': 'Practice', 'not-found': 'Page not found'
};

function notifySessionChange() {
  try { localStorage.setItem('edumind_session_changed', String(Date.now())); } catch {}
}

function readSavedData(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function mergeAttempts(current, incoming) {
  const existingIds = new Set(current.map(item => item.id));
  return [...current, ...incoming.filter(item => !existingIds.has(item.id))];
}

const emptyQuestions = [];
const profilePath = '/profile';
const studioPath = '/studio';

const studioPanels = [
  { id: 'sources', label: 'Sources' },
  { id: 'chat', label: 'Tutor chat' },
  { id: 'assessments', label: 'Assessments' }
];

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
  const [currentUser, setCurrentUser] = useState(null);

  const [routeLocation, setRouteLocation] = useState(readRouteLocation);
  const [prepExamId, setPrepExamId] = useState(() => prepRouteContext().examId || 'gate_cs');
  const [prepSection, setPrepSection] = useState(() => prepRouteContext().section || 'overview');
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [catalogError, setCatalogError] = useState(false);
  const [catalogRetry, setCatalogRetry] = useState(0);

  useEffect(() => {
    const title = viewMode === 'examprep'
      ? (prepSection === 'tools' ? 'Study Tools' : prepSection === 'pyq' ? 'PYQs' : prepSection.charAt(0).toUpperCase() + prepSection.slice(1)) + ' · ' + getExamTrack(prepExamId).name
      : titles[viewMode];
    document.title = (title || 'Study') + ' | EduMind AI';
  }, [viewMode, prepExamId, prepSection, catalogRevision]);
  useEffect(() => {
    const controller = new AbortController();
    setCatalogError(false);
    loadExamTracks(controller.signal).then(() => {
      if (controller.signal.aborted) return;
      setCatalogRevision(value => value + 1);
      const examRoute = examPrepRoute(window.location.pathname.toLowerCase());
      if (examRoute && viewMode === 'not-found') {
        setPrepExamId(examRoute.examId);
        setPrepSection(examRoute.section);
        setViewMode('examprep');
      }
    }).catch(() => {
      if (!controller.signal.aborted) setCatalogError(true);
    });
    return () => controller.abort();
  }, [viewMode, catalogRetry, currentUser?.role]);

  // User Authentication State
  const accountRef = useRef(null);
  accountRef.current = currentUser?.id || null;
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionError, setSessionError] = useState(false);
  const [sessionRetry, setSessionRetry] = useState(0);
  useEffect(() => {
    let active = true;
    try { localStorage.removeItem('edumind_user'); } catch {}
    setSessionError(false);
    authSession().then(user => {
      if (active && !accountRef.current) setCurrentUser(user);
    }).catch(() => {
      if (active && !accountRef.current) setSessionError(true);
    }).finally(() => {
      if (active) setSessionReady(true);
    });
    return () => { active = false; };
  }, [sessionRetry]);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loginPromptMessage, setLoginPromptMessage] = useState('');
  const [landingAction, setLandingAction] = useState(null);

  // Workspace State
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspaceId, selectWorkspace] = useState('ws_default');
  const workspaceRef = useRef('ws_default');
  const [studioStarted, setStudioStarted] = useState(false);
  const [workspaceError, setWorkspaceError] = useState(false);
  const [studioError, setStudioError] = useState(false);
  const [studioRetry, setStudioRetry] = useState(0);
  const [historyError, setHistoryError] = useState(false);
  const [historyRetry, setHistoryRetry] = useState(0);
  const [bankRetry, setBankRetry] = useState(0);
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
  const [sourcesOpen, setSourcesOpen] = useState(true);
  const [assessmentsOpen, setAssessmentsOpen] = useState(true);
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
  const [practiceSyncError, setPracticeSyncError] = useState(false);

  // Modals
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [previewSource, setPreviewSource] = useState(null);

  const [recentQuizzes, setRecentQuizzes] = useState([]);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [snapshotRevision, setSnapshotRevision] = useState(0);
  const [latestResults, setLatestResults] = useState({});
  const [questionBanks, setQuestionBanks] = useState({});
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
    setActiveQuiz(readDraft(quizStorageKey));
    setLoadedExamAccount(accountKey);
    const handleChange = event => {
      if (event.key === quizStorageKey) setActiveQuiz(readDraft(quizStorageKey));
      const track = examTracks.find(({ id }) => resultKeyFor(id) === event.key);
      if (track) setLatestResults(results => ({ ...results, [track.id]: readSavedData(event.key) }));
    };
    window.addEventListener('storage', handleChange);
    return () => window.removeEventListener('storage', handleChange);
  }, [sessionReady, accountKey, quizStorageKey, resultKeyFor]);

  useEffect(() => {
    if (!sessionReady || !currentUser) return;
    setLatestResults(results => {
      const missing = examTracks.filter(({ id }) => !Object.hasOwn(results, id));
      if (!missing.length) return results;
      return { ...results, ...Object.fromEntries(missing.map(({ id }) => [id, readSavedData(resultKeyFor(id))])) };
    });
  }, [sessionReady, accountKey, resultKeyFor, catalogRevision]);

  useEffect(() => {
    if (!sessionReady || !currentUser) return;
    function readProgress() {
      const saved = restorePracticeDetails(loadStudyProgress(studyStorageKey),
        examTracks.map(track => readSavedData(resultKeyFor(track.id))));
      studyProgressRef.current = saved;
      setStudyProgress(saved);
    }
    function handleChange(event) {
      if (event.key === studyStorageKey) readProgress();
    }
    readProgress();
    window.addEventListener('storage', handleChange);
    return () => window.removeEventListener('storage', handleChange);
  }, [sessionReady, currentUser?.id, studyStorageKey, resultKeyFor, catalogRevision]);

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
    let active = true;
    fetchExamPrepQuestions({ examId: prepExamId }).then(result => {
      if (active) setQuestionBanks(banks => ({ ...banks, [prepExamId]: result.questions || [] }));
    }).catch(() => {
      if (active) setQuestionBanks(banks => ({ ...banks, [prepExamId]: banks[prepExamId] || null }));
    });
    return () => { active = false; };
  }, [currentUser?.id, sessionReady, loadPrepBank, prepExamId, bankRetry]);

  const trackHistory = useMemo(
    () => examPrepHistory.filter(attempt => (attempt.quiz?.track || 'gate_cs') === prepExamId),
    [examPrepHistory, prepExamId]
  );
  const dashboardProgress = useMemo(() => {
    const matchesExam = run => (run.examId || 'gate_cs') === prepExamId;
    const runsById = new Map(studyProgress.topicRuns?.map(run => [run.id, run]));
    const matchesDaily = run => matchesExam(run.examId ? run : runsById.get(run.id) || run);
    return {
      ...studyProgress,
      weekly: weeklyScores(studyProgress, prepExamId),
      dailyRuns: studyProgress.dailyRuns?.filter(matchesDaily),
      topicRuns: studyProgress.topicRuns?.filter(matchesExam),
      review: Object.fromEntries(Object.entries(studyProgress.review).filter(([, entry]) =>
        entry?.question && bookmarkExam(entry.question) === prepExamId))
    };
  }, [studyProgress, prepExamId]);
  const trackPracticeActivity = useMemo(() => {
    const localRuns = new Map(studyProgress.topicRuns?.map(run => [run.id, run]));
    return practiceActivity.filter(run => (run.examId || localRuns.get(run.id)?.examId || 'gate_cs') === prepExamId);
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
        const missing = practiceRunsToSync(activity, studyProgress);
        setPracticeActivity(activity);
        if (!missing.length) {
          setPracticeSyncError(false);
          return;
        }
        await Promise.allSettled(missing.map(savePracticeActivity));
        if (!active) return;
        const refreshed = await fetchPracticeActivity();
        if (!active) return;
        setPracticeActivity(refreshed.activity);
        setPracticeSyncError(practiceRunsToSync(refreshed.activity, studyProgress).length > 0);
      } catch {
        if (active) setPracticeSyncError(true);
      }
    }

    syncActivity();
    window.addEventListener('online', syncActivity);
    return () => { active = false; window.removeEventListener('online', syncActivity); };
  }, [currentUser?.id, sessionReady, loadedExamAccount, accountKey, historyRetry, studyProgress.dailyRuns, studyProgress.topicRuns]);

  const saveStudyProgress = useCallback(progress => {
    studyProgressRef.current = progress;
    setStudyProgress(progress);
    try { localStorage.setItem(studyStorageKey, JSON.stringify(progress)); } catch {}
  }, [studyStorageKey]);

  const bookmarkStatus = useBookmarkSync(
    sessionReady && currentUser && loadedExamAccount === accountKey ? accountKey : null,
    prepExamId, questionBanks[prepExamId], studyProgressRef, studyProgress.bookmarkChanges, saveStudyProgress
  );

  function toggleStudyBookmark(question) {
    saveStudyProgress(updateBookmark(studyProgressRef.current, { ...question, examId: question.examId || prepExamId }));
  }

  function recordPrepResult(data, countSubjectPractice) {
    const previous = studyProgressRef.current;
    const completedAt = Date.now();
    const runId = data.quiz.sessionId || (data.quiz.practice && routeLocation.entry.snapshotId) || globalThis.crypto?.randomUUID?.() || completedAt + '-' + Math.random().toString(36).slice(2);
    const result = { ...data, topicRunId: runId, topicCompletedAt: completedAt };
    const { progress, recovered, attemptedCount, correctCount } = recordStudyResult(previous, result, countSubjectPractice, completedAt);
    const week = data.quiz.weeklyChallenge?.week;
    const examId = getExamTrack(data.quiz.track).id;
    const weekly = weeklyScores(previous, examId);
    const sameExamAttempts = examPrepHistory.filter(attempt => (attempt.quiz?.track || 'gate_cs') === examId);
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
      dailyRuns: recordDailyActivity(previous, result, attemptedCount, correctCount)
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

  // Keep the account's prep history independent of the selected Studio workspace.
  useEffect(() => {
    if (!currentUser || !sessionReady) return;
    let active = true;
    setHistoryError(false);
    fetchExamHistory({ workspaceId: 'ws_gate_prep', category: 'examprep' }).then(({ history }) => {
      if (!Array.isArray(history)) throw new Error('Invalid attempt history');
      if (active) setExamPrepHistory(current => mergeAttempts(current, history));
    }).catch(() => { if (active) setHistoryError(true); });
    return () => { active = false; };
  }, [accountKey, historyRetry, sessionReady]);

  useEffect(() => {
    if (viewMode === 'studio' && currentUser) setStudioStarted(true);
  }, [viewMode, accountKey]);

  function setActiveWorkspaceId(id) {
    if (id === workspaceRef.current) return;
    workspaceRef.current = id;
    selectWorkspace(id);
    setSources([]);
    setSelectedIds([]);
    setPreviewSource(null);
    setStudioExamHistory([]);
    setRecentQuizzes([]);
    setStudioError(false);
    setLoadingSources(true);
    setUploading(false);
    setGeneratingQuiz(false);
  }

  function isCurrentWorkspace() {
    return accountRef.current === accountKey && workspaceRef.current === activeWorkspaceId;
  }

  useEffect(() => {
    if (!studioStarted || !currentUser || loadedWorkspaceAccount !== accountKey) return;
    let active = true;
    setWorkspaceError(false);
    loadWorkspaces(() => active && accountRef.current === accountKey);
    return () => { active = false; };
  }, [currentUser?.id, loadedWorkspaceAccount, accountKey, studioStarted, studioRetry]);

  useEffect(() => {
    if (!studioStarted || !currentUser || loadedWorkspaceAccount !== accountKey) return;
    let active = true;
    loadWorkspaceData(activeWorkspaceId, () => active && isCurrentWorkspace());

    try {
      localStorage.setItem('edumind_active_workspace_id_' + accountKey, activeWorkspaceId);
      const saved = localStorage.getItem('edumind_recent_quizzes_' + accountKey + '_' + activeWorkspaceId);
      setRecentQuizzes(saved ? JSON.parse(saved).filter(quiz => !quiz.isMock) : []);
    } catch {
      setRecentQuizzes([]);
    }
    return () => { active = false; };
  }, [activeWorkspaceId, currentUser?.id, accountKey, loadedWorkspaceAccount, studioStarted, studioRetry]);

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
        if (!res.workspaces.some(w => w.id === workspaceRef.current)) {
          setActiveWorkspaceId(res.workspaces[0].id);
        }
      } else {
        setWorkspaces([]);
      }
    } catch (err) {
      if (isActive()) setWorkspaceError(true);
    }
  }

  async function loadWorkspaceData(wsId, isActive) {
    setLoadingSources(true);
    setStudioError(false);
    const [files, attempts] = await Promise.allSettled([
      fetchSources(wsId),
      fetchExamHistory({ workspaceId: wsId, category: 'studio' })
    ]);
    if (!isActive()) return;
    const list = files.value?.sources;
    const history = attempts.value?.history;
    if (Array.isArray(list)) {
      setSources(list);
      const ids = list.map(file => file.id);
      setSelectedIds(current => sources.length ? current.filter(id => ids.includes(id)) : ids);
    }
    if (Array.isArray(history)) setStudioExamHistory(current => mergeAttempts(current, history));
    setStudioError(!Array.isArray(list) || !Array.isArray(history));
    setLoadingSources(false);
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
      if (accountRef.current !== accountKey) return;
      const remaining = workspaces.filter(w => w.id !== id);
      setWorkspaces(remaining);
      if (workspaceRef.current === id) {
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
      if (res.files && isCurrentWorkspace()) {
        setSources((prev) => [...res.files, ...prev]);
        setSelectedIds((prev) => [...res.files.map((f) => f.id), ...prev]);
      }
    } catch (err) {
      alert(`Upload failed: ${err.message}`);
    } finally {
      if (isCurrentWorkspace()) setUploading(false);
    }
  }

  async function handleCreateNote({ title, content }) {
    const res = await createNote({ title, content, workspaceId: activeWorkspaceId });
    if (res.note && isCurrentWorkspace()) {
      setSources((prev) => [res.note, ...prev]);
      setSelectedIds((prev) => [res.note.id, ...prev]);
    }
  }

  async function handleDeleteSource(source) {
    if (!window.confirm(`Are you sure you want to delete "${source.original_name}"?`)) return;
    try {
      await deleteSource(source.id);
      if (!isCurrentWorkspace()) return;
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

      if (res.quiz && isCurrentWorkspace()) {
        updateRecentQuizzes([res.quiz, ...recentQuizzes]);
      }
    } catch (err) {
      alert(`Quiz generation failed: ${err.message}`);
    } finally {
      if (isCurrentWorkspace()) setGeneratingQuiz(false);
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
    if (activeQuiz) removeDraft(activeQuiz);
    if (!saveDraft(quizStorageKey, session)) session.temporary = true;
    try { localStorage.setItem(originStorageKey, detectedOrigin); } catch {}
    const examId = detectedOrigin === 'examprep' ? getExamTrack(quiz.track).id : prepExamId;
    if (detectedOrigin === 'examprep') setPrepExamId(examId);
    setActiveQuiz(session);
    navigateTo('/exam', 'exam', false, returnEntry(examId));
  }

  function removeDraft(quiz) {
    discardDraft('edumind_cbt_session_' + accountKey + '_' + (quiz.sessionId || quiz.generatedAt || 'active'));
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

  const mostRecentPrepResult = latestResult || (trackHistory[0]?.quiz?.questions?.length ? attemptResult(trackHistory[0]) : null);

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

    removeDraft(quiz);
    if (readDraft(quizStorageKey)?.sessionId === quiz.sessionId) discardDraft(quizStorageKey);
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
      if (!isExamPrep && targetWorkspaceId !== workspaceRef.current) return;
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
    const sameDashboard = viewMode === 'examprep' && prepExamId === examId;
    navigateTo(examPrepPath(examId, section) + search, 'examprep', sameDashboard);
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
    setSessionError(false);
    setCurrentUser(userData);
    setIsLoginModalOpen(false);
    setLoginPromptMessage('');
    notifySessionChange();
    if (viewMode === 'landing' && landingAction) {
      setLandingAction(null);
      if (landingAction.destination === 'support') return;
      if (landingAction.destination === 'studio') return openStudio();
      if (landingAction.examId && isExamPrepTrack(landingAction.examId)) {
        return openExamPrep(landingAction.section, landingAction.examId);
      }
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
    try {
      await authLogout();
    } catch {
      window.alert('Could not sign out. Check your connection and try again.');
      return;
    }
    resetPrivateState();
    openLanding();
    notifySessionChange();
  }

  function resetPrivateState() {
    accountRef.current = null;
    clearPendingDrafts();
    setCurrentUser(null);
    const privatePrefixes = ['edumind_recent_quizzes_' + accountKey + '_', 'edumind_cbt_session_' + accountKey + '_', customResultPrefix];
    try {
      for (const key of Object.keys(localStorage)) {
        if (key === quizStorageKey || key === originStorageKey || key === resultStorageKey || key === sscResultStorageKey || privatePrefixes.some(prefix => key.startsWith(prefix))) {
          localStorage.removeItem(key);
        }
      }
    } catch {}
    setStudioStarted(false);
    setQuestionBanks({});
    setHistoryError(false);
    // Clear all in-memory user data immediately so that nothing persists in the UI
    setSources([]);
    setSelectedIds([]);
    setStudioExamHistory([]);
    setExamPrepHistory([]);
    setPracticeActivity([]);
    setPracticeSyncError(false);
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
    let request = 0;
    function refreshSession(event) {
      if (event.type === 'storage' && event.key !== 'edumind_session_changed') return;
      const version = ++request;
      authSession().then(user => {
        if (!active || request !== version || accountRef.current !== (currentUser?.id || null)) return;
        setSessionError(false);
        if (user?.id === currentUser?.id && user?.role === currentUser?.role
          && user?.targetExam === currentUser?.targetExam && user?.name === currentUser?.name
          && user?.email === currentUser?.email && user?.mobileNumber === currentUser?.mobileNumber) return;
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
  }, [currentUser?.id, currentUser?.role, currentUser?.name, currentUser?.targetExam, currentUser?.email, currentUser?.mobileNumber, accountKey, quizStorageKey, originStorageKey]);

  useEffect(() => {
    if (!currentUser || !sessionReady || loadedExamAccount !== accountKey || viewMode === 'exam' || !activeQuiz?.deadline || getExamOrigin(activeQuiz) !== 'examprep') return;

    function submitExpiredExam() {
      if (Date.now() < activeQuiz.deadline) return;
      if (readDraft(quizStorageKey)?.sessionId !== activeQuiz.sessionId) return;
      const saved = readDraft('edumind_cbt_session_' + accountKey + '_' + activeQuiz.sessionId) || {};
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
    return <main className="grid min-h-dvh place-items-center bg-canvas p-5 text-ink">
      <section className="w-full max-w-md space-y-3 ui-panel p-6">
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="text-sm text-body">{message}</p>
        <button type="button" onClick={onClick} className="min-h-10 rounded-lg bg-button px-3 text-sm font-semibold text-white">{label}</button>
      </section>
    </main>;
  }

  if (sessionError && !currentUser && viewMode !== 'landing') {
    return routeMessage('Couldn’t check your session', 'Check your connection and try again to restore your dashboard.',
      'Try again', () => { setSessionReady(false); setSessionRetry(value => value + 1); });
  }

  const customPath = window.location.pathname.toLowerCase().startsWith('/examprep/exam_');
  if (catalogError && ((viewMode === 'not-found' && customPath) || (viewMode === 'examprep' && !catalogRevision))) {
    return routeMessage('Couldn’t load your exam', 'The exam list is temporarily unavailable.',
      'Try again', () => setCatalogRetry(value => value + 1));
  }

  if (viewMode === 'not-found') {
    if (!catalogRevision && customPath) {
      return <main className="grid min-h-dvh place-items-center bg-canvas text-ink" role="status">Loading exam dashboard…</main>;
    }
    return routeMessage('Page not found', 'This address doesn’t match an EduMind page.', 'Back to home', openLanding);
  }

  if (currentUser?.role === 'student' && !currentUser.mobileNumber) {
    return <CandidateMobileForm key={currentUser.id} onSaved={setCurrentUser} onSignOut={handleLogoutUser} />;
  }

  if (viewMode === 'landing') {
    const examTrack = profileExamTrack(currentUser?.targetExam) || getExamTrack('gate_cs');
    function accessFromHome(action = null) {
      setLandingAction(action);
      setLoginPromptMessage('');
      setIsLoginModalOpen(true);
    }
    const selectedExam = landingAction?.examId && getExamTrack(landingAction.examId);
    return withStudyTaskAlerts(
      <>
        <LandingPage currentUser={currentUser} examTrack={examTrack}
          onOpenExam={(section = 'overview', examId = examTrack.id) => currentUser
            ? openExamPrep(section, examId)
            : accessFromHome({ destination: 'exam', section, examId })}
          onOpenStudio={currentUser ? openStudio : () => accessFromHome({ destination: 'studio' })}
          onOpenProfile={openProfile}
          onOpenAdmin={() => navigateTo('/admin', 'admin')}
          onSupportSignIn={() => accessFromHome({ destination: 'support' })}
          onRegister={() => accessFromHome({ destination: 'signup' })}
          onSignIn={() => accessFromHome()} />
        <LoginModal isOpen={isLoginModalOpen}
          initialTab={landingAction?.destination === 'signup' ? 'signup' : 'signin'}
          initialExam={selectedExam?.name}
          loginPromptMessage={selectedExam ? 'Sign in to continue to ' + selectedExam.name + '.' : ''}
          onClose={() => {
            setLandingAction(null);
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
          historyError={historyError || (prepSection === 'progress' && practiceSyncError)}
          onRetryHistory={() => setHistoryRetry(value => value + 1)}
          onRetryQuestions={() => setBankRetry(value => value + 1)}
          practiceActivity={trackPracticeActivity}
          section={prepSection}
          librarySearch={routeLocation.search}
          onSectionChange={openExamPrep}
          onOpenAccount={openProfile}
          onLaunchExam={(quiz) => handleLaunchExam(quiz, 'examprep')}
          onReviewAttempt={handleReviewPastAttempt}
          onStartPractice={handleStartPractice}
          studyProgress={dashboardProgress}
          bookmarkStatus={bookmarkStatus}
          prepPerformance={prepPerformance}
          dbQuestions={prepQuestions}
          questionBankStatus={questionBanks[prepExamId] === undefined ? 'loading' : questionBanks[prepExamId] === null ? 'unavailable' : 'ready'}
          studyTasks={studyTasks}
          onToggleBookmark={toggleStudyBookmark}
          resumeTestId={activeQuiz?.id}
          onResumeExam={loadedExamAccount === accountKey && activeQuiz && getExamOrigin(activeQuiz) === 'examprep' &&
            (activeQuiz.track || 'gate_cs') === prepExamId ? resumeExam : undefined}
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
          onReturnToPrep={() => openExamPrep('overview', profileExamTrack(currentUser?.targetExam)?.id || prepExamId)}
        />
      );
    }
    return (
      <Suspense fallback={<main className="p-4 text-sm text-body" role="status">Loading Admin…</main>}>
        <AdminPasswordConfirmation key={accountKey} account={currentUser}>
          <AdminPortal
            currentUser={currentUser}
            onReturnToPrep={() => openExamPrep('overview', profileExamTrack(currentUser?.targetExam)?.id || prepExamId)}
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
        onSignIn={() => { setLoginPromptMessage(''); setIsLoginModalOpen(true); }}>
        <div className="studio-toggles">
          <SidebarToggle controls="studio-sources" label="sources" expanded={sourcesOpen} onToggle={() => setSourcesOpen(value => !value)} />
          <SidebarToggle controls="studio-assessments" label="assessments" expanded={assessmentsOpen} right onToggle={() => setAssessmentsOpen(value => !value)} />
        </div>
      </DashboardHeader>

      {(workspaceError || studioError) && (
        <div role="alert" className="app-notice">
          <span>Some workspace data couldn’t load. Check your connection.</span>
          <button type="button" onClick={() => setStudioRetry(value => value + 1)}>Try again</button>
        </div>
      )}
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
          className={`${studioPanel === 'sources' ? 'flex' : 'hidden'} studio-panel ${sourcesOpen ? 'min-[1100px]:flex' : 'min-[1100px]:hidden'} w-full min-[1100px]:w-[min(var(--studio-panel-width),30vw)] shrink-0 h-full rounded-2xl overflow-hidden bg-paper border flex-col`}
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
          label="Sources panel width" controls="studio-sources" width={leftSidebarWidth} min={220}
          className={sourcesOpen ? '!hidden min-[1100px]:!flex' : '!hidden'}
          onResize={handleLeftSidebarResize}
          onReset={handleLeftSidebarReset}
          onDragStart={() => setIsResizing(true)}
          onDragEnd={handleLeftSidebarDragEnd}
        />

        {/* Center Panel: Central Chat Hub / Study Workspace */}
        <main aria-label="Studio tutor chat"
          id="studio-chat"
          className={`${studioPanel === 'chat' ? 'flex' : 'hidden'} studio-panel min-[1100px]:flex flex-1 h-full min-w-0 rounded-2xl overflow-hidden bg-paper border flex-col ${
            isResizing ? 'transition-none pointer-events-none' : ''
          }`}
        >
          <ChatHub
            key={accountKey + ':' + activeWorkspaceId}
            sourcesLoading={loadingSources || !studioStarted}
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
          label="Assessments panel width" controls="studio-assessments" width={rightSidebarWidth} min={260} right
          className={assessmentsOpen ? '!hidden min-[1100px]:!flex' : '!hidden'}
          onResize={handleRightSidebarResize}
          onReset={handleRightSidebarReset}
          onDragStart={() => setIsResizing(true)}
          onDragEnd={handleRightSidebarDragEnd}
        />

        {/* Right Panel: The AI Studio & Recent Outputs */}
        <aside aria-label="Studio assessments"
          id="studio-assessments"
          style={{ '--studio-panel-width': `${rightSidebarWidth}px` }}
          className={`${studioPanel === 'assessments' ? 'flex' : 'hidden'} studio-panel ${assessmentsOpen ? 'min-[1100px]:flex' : 'min-[1100px]:hidden'} w-full min-[1100px]:w-[min(var(--studio-panel-width),30vw)] shrink-0 h-full rounded-2xl overflow-hidden bg-paper border flex-col`}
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
      <NoteModal key={activeWorkspaceId}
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
