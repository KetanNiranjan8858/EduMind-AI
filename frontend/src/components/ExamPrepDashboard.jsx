import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Bookmark, CheckCircle2, ClipboardList, Clock, Coins, ListChecks, MessageSquare, SkipForward, Target, Trophy, XCircle } from 'lucide-react';
import { sendChatMessage, fetchCoinLeaderboard, fetchExamDashboard, fetchExamPrepSubjects, fetchExamPrepTests, deleteExamPrepTest } from '../utils/api';
import { useAdminPasswordConfirmation } from './admin/AdminPasswordConfirmation';
import DashboardHeader from './DashboardHeader';
import PyqPapers from './examprep/PyqPapers';
import {
  ExamPrepNavigation,
  ExamPrepSubjectSidebar,
  ExamPrepTestsView,
  ExamPrepAiSidebar,
  SubjectAnalyticsModal,
  GenerateExamModal
} from './examprep';
import StudyToolsSidebar, { useStudentStudyData } from './examprep/StudyToolsSidebar';
import StudyTaskList from './examprep/StudyTaskList';
import StudyOverview from './examprep/StudyOverview';
import PrepPerformanceAnalysis from './examprep/PrepPerformanceAnalysis';
import QuestionBankPractice from './examprep/QuestionBankPractice';
import ResourceLibrary from './examprep/ResourceLibrary';
import { formatTime, summarizeExamSubjects } from '../utils/helpers';
import { isPerformanceQuestion, prepCoachingContext } from '../utils/prepPerformance';
import { questionProgressTotals } from '../utils/dailyActivity';
import { formatPace } from '../utils/attemptMetrics';
import PrepRewards, { CoinLeaderboardSidebar, QuestionCoverageRing } from './examprep/PrepRewards';
import { questionCoverage } from '../utils/questionCoverage';
import { questionFrequency } from '../../../backend/src/utils/questionFrequency';

const studyTools = [
  { id: 'tasks', label: 'Study to-do list', icon: ClipboardList },
  { id: 'tutor', label: 'AI Tutor', icon: MessageSquare },
  { id: 'revision', label: 'Revision Queue', icon: Bookmark },
  { id: 'challenge', label: 'Weekly Challenge', icon: Trophy }
];

/**
 * Shared exam preparation dashboard
 * Modularized into focused subcomponents in /components/examprep/
 */
export default function ExamPrepDashboard({
  exam,
  currentUser,
  studyStreak,
  examHistory = [],
  historyError,
  onRetryHistory,
  onRetryQuestions,
  practiceActivity,
  section = 'overview',
  librarySearch = '',
  onSectionChange,
  onOpenAccount,
  onLaunchExam,
  onReviewAttempt,
  onStartPractice,
  studyProgress,
  bookmarkStatus,
  prepPerformance,
  dbQuestions,
  questionBankStatus,
  studyTasks,
  onToggleBookmark,
  resumeTestId,
  onResumeExam,
  onOpenLatestResult,
  onReviewMistakes,
  onReturnToStudio,
  onReturnHome,
  onRequireLogin
}) {
  const confirmAdminChange = useAdminPasswordConfirmation();
  const [activeTool, setActiveTool] = useState('tasks');

  // Database-backed Questions, Subjects and Published Tests State
  const [dbSubjects, setDbSubjects] = useState(exam.subjects);
  const [publishedTests, setPublishedTests] = useState([]);
  const [lastGeneratedId, setLastGeneratedId] = useState(null);
  const [loadingDb, setLoadingDb] = useState(true);
  const [testLoadFailed, setTestLoadFailed] = useState(false);
  const [testRefresh, setTestRefresh] = useState(0);
  const [overview, setOverview] = useState(null);
  const [rewards, setRewards] = useState(null);
  const [rewardError, setRewardError] = useState('');
  const [rewardRefresh, setRewardRefresh] = useState(0);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const refreshRewards = () => setRewardRefresh(value => value + 1);
  const lastPaperId = examHistory[0]?.id;
  const lastPracticeId = practiceActivity?.[0]?.id;

  useEffect(() => {
    if (!currentUser) return;
    const controller = new AbortController();
    setRewardError('');
    fetchCoinLeaderboard(exam.id, controller.signal).then(data => {
      if (!controller.signal.aborted) setRewards(data);
    }).catch(error => {
      if (!controller.signal.aborted) setRewardError(error.message);
    });
    return () => controller.abort();
  }, [currentUser?.id, exam.id, lastPaperId, lastPracticeId, rewardRefresh]);

  // Handle test created from modal
  function handleTestGenerated(newTest) {
    const test = { ...newTest, title: newTest.title || newTest.quizTitle };
    setPublishedTests((prev) => [test, ...prev.filter((item) => item.id !== test.id)]);
    // Reset the list's search after a successful save so the new card is visible.
    setLastGeneratedId(test.id);
  }

  // Handle test deletion
  async function handleDeleteTest(testId, testTitle) {
    const prompt = `Delete mock test “${testTitle}”?`;
    const isPrivate = publishedTests.find(test => test.id === testId)?.isPrivate;
    try {
      if (isPrivate) {
        if (!window.confirm(prompt)) return;
        await deleteExamPrepTest(testId);
      } else {
        await confirmAdminChange(prompt, password => deleteExamPrepTest(testId, password));
      }
      setPublishedTests((prev) => prev.filter((t) => t.id !== testId));
    } catch (err) {
      if (err.name !== 'AbortError') alert('Failed to delete test: ' + err.message);
    }
  }

  useEffect(() => {
    let active = true;
    setLoadingDb(true);
    setTestLoadFailed(false);
    fetchExamPrepTests(exam.id).then(result => {
      if (!active) return;
      if (Array.isArray(result.tests)) setPublishedTests(result.tests);
      else setTestLoadFailed(true);
    }).catch(() => {
      if (active) setTestLoadFailed(true);
    }).finally(() => {
      if (active) setLoadingDb(false);
    });
    return () => { active = false; };
  }, [exam.id, testRefresh]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetchExamPrepSubjects(exam.id), fetchExamDashboard(exam.id)
    ]).then(([subjects, content]) => {
      if (!active) return;
      if (subjects.status === 'fulfilled' && subjects.value.subjects?.length) {
        setDbSubjects(exam.subjects.map(subject => ({
          ...subject, ...subjects.value.subjects.find(saved => saved.id === subject.id)
        })));
      }
      if (content.status === 'fulfilled') setOverview(content.value);
    });
    return () => { active = false; };
  }, [exam]);

  // Left Sidebar: Checkbox selection of subjects (Default: ['all'])
  const [selectedSubjectIds, setSelectedSubjectIds] = useState(['all']);
  const practiceQuery = new URLSearchParams(librarySearch);
  const requestedBank = practiceQuery.get('questions');
  const questionMode = ['important', 'saved'].includes(requestedBank) ? requestedBank : 'mock';

  // Modal State: Subject-wise Detailed Analytics Modal
  const [showSubjectAnalytics, setShowSubjectAnalytics] = useState(false);

  // Modal State: Generate Custom Exam for Attempt Modal
  const [generation, setGeneration] = useState(null);

  // AI Assistant Chat State
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [isAiThinking, setIsAiThinking] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    if (chatMessages.length && activeTool === 'tutor' && section === 'tools') {
      chatEndRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [chatMessages, isAiThinking, activeTool, section]);

  // List of all individual official subject IDs (excluding 'all')
  const allSubjectIds = useMemo(() => {
    return dbSubjects.filter((s) => s.id !== 'all').map((s) => s.id);
  }, [dbSubjects]);

  // Determine if all subjects are currently selected
  const isAllSelected = useMemo(() => {
    return (
      selectedSubjectIds.includes('all') ||
      allSubjectIds.every((id) => selectedSubjectIds.includes(id))
    );
  }, [selectedSubjectIds, allSubjectIds]);

  // Handle checking / unchecking a subject
  function handleToggleSubject(subjectId) {
    if (subjectId === 'all') {
      if (isAllSelected) {
        setSelectedSubjectIds([]);
      } else {
        setSelectedSubjectIds(['all']);
      }
      return;
    }

    setSelectedSubjectIds((prev) => {
      let current = prev.includes('all') ? [...allSubjectIds] : [...prev];
      if (current.includes(subjectId)) {
        current = current.filter((id) => id !== subjectId);
      } else {
        current = [...current, subjectId];
      }

      if (allSubjectIds.every((id) => current.includes(id))) {
        return ['all'];
      }
      return current;
    });
  }

  const mockTotals = useMemo(() => questionProgressTotals(examHistory), [examHistory]);
  const progressTotals = useMemo(() => questionProgressTotals(examHistory, practiceActivity, studyProgress),
    [examHistory, practiceActivity, studyProgress]);
  const scored = progressTotals.correct + progressTotals.wrong;
  const subjectProgress = useMemo(() => summarizeExamSubjects(examHistory), [examHistory]);
  const studyData = useStudentStudyData(dbQuestions, dbSubjects, subjectProgress, studyProgress);
  const frequency = useMemo(() => questionFrequency({
    attempts: examHistory, practice: [...(practiceActivity || []), ...(studyProgress.dailyRuns || [])],
    runs: studyProgress.topicRuns,
    generated: publishedTests.filter(test => test.isPrivate && (!test.examId || test.examId === exam.id))
      .map(test => (test.questions || []).map(q => q.dbQuestionId ?? q.id))
  }), [examHistory, practiceActivity, studyProgress.dailyRuns, studyProgress.topicRuns, publishedTests, exam.id]);
  const coverage = useMemo(() => questionCoverage(dbQuestions, examHistory, practiceActivity || [],
    studyProgress.topicRuns || [], rewards?.answered || []), [dbQuestions, examHistory, practiceActivity, studyProgress.topicRuns, rewards]);

  // Detailed Subject-Wise Analytics Breakdown
  const subjectAnalytics = useMemo(() => {
    const rows = new Map(coverage.rows.map(row => [row.id, row]));
    return dbSubjects.filter((s) => s.id !== 'all').map((subject) => {
      const mock = subjectProgress.get(subject.id);
      const { attempted = 0, correct = 0, wrong: incorrect = 0 } = rows.get(subject.id) || {};
      const scored = correct + incorrect;
      const attemptsCount = mock?.attemptsCount || 0;

      const subjAccuracy = scored ? Math.round((correct / scored) * 100) : null;
      const avgTime = mock?.timedQuestions ? Math.round(mock.timeSeconds / mock.timedQuestions) : null;

      const bankQuestionsCount = subject.questionCount ?? 0;

      let status = attempted > 0 ? 'Score unavailable' : 'Not Attempted';
      let statusColor = 'slate';
      if (scored > 0) {
        if (subjAccuracy >= 75) {
          status = 'Strong';
          statusColor = 'emerald';
        } else if (subjAccuracy >= 50) {
          status = 'Moderate';
          statusColor = 'blue';
        } else {
          status = 'Needs Practice';
          statusColor = 'amber';
        }
      }

      return {
        ...subject,
        attemptsCount,
        attempted,
        correct,
        incorrect,
        accuracy: subjAccuracy,
        avgTime,
        bankQuestionsCount,
        status,
        statusColor
      };
    });
  }, [dbSubjects, subjectProgress, coverage]);
  const attemptedSubjectIds = new Set(subjectAnalytics.filter(subject => subject.attempted > 0).map(subject => subject.id));

  const { focusSubject, bestSubject } = useMemo(() => {
    const subjectsWithAnswers = subjectAnalytics.filter(subject => subject.accuracy !== null)
      .sort((a, b) => a.accuracy - b.accuracy);
    const weakest = subjectsWithAnswers[0];
    const strongest = subjectsWithAnswers.at(-1);
    return weakest && strongest.accuracy > weakest.accuracy
      ? { focusSubject: weakest, bestSubject: strongest }
      : { focusSubject: null, bestSubject: null };
  }, [subjectAnalytics]);

  // Handle AI Chat submission
  async function handleSendChatMessage(customQuery) {
    if (!currentUser) return onRequireLogin();
    const text = (customQuery || chatInput).trim();
    if (!text || isAiThinking) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text
    };

    setChatMessages((prev) => [...prev, userMsg]);
    if (!customQuery) setChatInput('');
    setIsAiThinking(true);

    try {
      const res = await sendChatMessage({
        sourceIds: [],
        messages: chatMessages.map((m) => ({ sender: m.sender, text: m.text })),
        userQuery: text,
        workspaceId: exam.tutorWorkspace,
        performanceContext: isPerformanceQuestion(text) ? prepCoachingContext(prepPerformance, studyData.subjects) : undefined
      });

      const aiMsg = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        text: res.reply || 'Here is the conceptual breakdown for your query.'
      };

      setChatMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'ai',
          text: `⚠️ **Notice**: ${err.message || 'Could not fetch response. Please try again.'}`
        }
      ]);
    } finally {
      setIsAiThinking(false);
    }
  }

  function handleChatKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendChatMessage();
    }
  }

  function handleClearChat() {
    setChatMessages([]);
  }

  const skippedLabel = progressTotals.missingSkips
    ? (progressTotals.skipped ? progressTotals.skipped.toLocaleString() + '+' : '—')
    : progressTotals.skipped;
  const progressCards = [
    ['Attempted', progressTotals.attempted, ListChecks, 'attempted'],
    ['Skipped', skippedLabel, SkipForward, 'skipped'],
    ['Correct', scored || !progressTotals.unscored ? progressTotals.correct : '—', CheckCircle2, 'correct'],
    ['Wrong', scored || !progressTotals.unscored ? progressTotals.wrong : '—', XCircle, 'wrong'],
    ['Accuracy', progressTotals.accuracy === null ? '—' : progressTotals.accuracy + '%', Target, 'accuracy'],
    ['Avg. time per question', formatPace(progressTotals.averageQuestionSeconds), Clock, 'time']
  ];
  const subjectFilters = <ExamPrepSubjectSidebar className="w-full"
    subjects={dbSubjects} isAllSelected={isAllSelected} selectedSubjectIds={selectedSubjectIds}
    onToggleSubject={handleToggleSubject} onSelectAll={() => setSelectedSubjectIds(['all'])}
    onClearAll={() => setSelectedSubjectIds([])} allSubjectIds={allSubjectIds} />;

  const testLoadError = testLoadFailed && (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p role="alert">Couldn’t load the full test list. Please try again.</p>
      <button type="button" className="prep-secondary" onClick={() => setTestRefresh(value => value + 1)}>Retry</button>
    </div>
  );

  const studyToolContent = activeTool === 'tasks' ? <StudyTaskList {...studyTasks} />
    : activeTool === 'tutor' ? (
      <ExamPrepAiSidebar examName={exam.name} tutorPrompts={exam.tutorPrompts}
        className="w-full min-h-[29rem] lg:max-h-[70dvh]"
        chatMessages={chatMessages} chatInput={chatInput} onChangeChatInput={setChatInput}
        onKeyDownChatInput={handleChatKeyDown} onSendMessage={handleSendChatMessage} onClearChat={handleClearChat}
        isAiThinking={isAiThinking} chatEndRef={chatEndRef}
        hasPerformanceData={prepPerformance.papers.length > 0 || prepPerformance.weakTopics.length > 0}
        focusSubject={focusSubject} bestSubject={bestSubject} accuracy={progressTotals.accuracy} totalAttempted={scored} />
    ) : activeTool === 'challenge' && (loadingDb || testLoadError) ? (
      <div className="prep-surface p-4">{loadingDb ? <p role="status">Loading challenge…</p> : testLoadError}</div>
    ) : (
      <div className="prep-surface">
        <StudyToolsSidebar key={activeTool} activeTool={activeTool} studyData={studyData} frequency={frequency}
          progress={studyProgress} tests={publishedTests} attempts={examHistory}
          onStartPractice={onStartPractice} onLaunchExam={onLaunchExam} onToggleBookmark={onToggleBookmark} />
      </div>
    );

  return (
    <div className={`exam-prep-frame prep-dashboard h-dvh overflow-hidden font-sans text-ink${section === 'overview' ? ' prep-dashboard-overview' : ''}`}>
      <DashboardHeader examName={exam.name} onHome={onReturnHome} user={currentUser} streak={studyStreak}
        onAccount={onOpenAccount} switchPath="/studio" onSwitch={onReturnToStudio}
        renderMobileMenu={rewardsMenu => <ExamPrepNavigation rewardsMenu={rewardsMenu} examId={exam.id} section={section} onSectionChange={onSectionChange} mobile />}>
        <button type="button" className="prep-coin-button" data-tooltip="Coins · Leaderboard" aria-label={(rewards?.coins ?? 0) + ' coins. Open leaderboard'}
          aria-haspopup="dialog" aria-expanded={showLeaderboard} aria-controls="coin-leaderboard-drawer"
          onClick={() => { setShowLeaderboard(true); refreshRewards(); }}>
          <Coins size={16} aria-hidden="true" />{rewards?.coins?.toLocaleString() ?? '—'}
        </button>
      </DashboardHeader>
      <ExamPrepNavigation examId={exam.id} section={section} onSectionChange={onSectionChange} />

      <main key={section} id={'examprep-' + section} className="prep-main min-w-0 min-h-0 overflow-y-auto">
        <div className="prep-shell">
          {historyError && (
            <div role="alert" className="app-notice mb-3 rounded-xl">
              <span>Some attempts couldn’t sync. Your progress may be incomplete.</span>
              <button type="button" onClick={() => onRetryHistory()}>Retry history</button>
            </div>
          )}
          {questionBankStatus === 'unavailable' && (
            <div role="alert" className="app-notice mb-3 rounded-xl">
              <span>Couldn’t load the question bank for {exam.name}.</span>
              <button type="button" onClick={() => onRetryQuestions()}>Retry questions</button>
            </div>
          )}
          {section === 'overview' && (
            <StudyOverview exam={exam} announcement={overview?.dashboard?.announcement} banner={overview?.configured ? overview.dashboard : null}
              questions={dbQuestions} bankStatus={questionBankStatus} frequency={frequency}
              analysis={prepPerformance} attempts={examHistory} activity={practiceActivity}
              progress={studyProgress} now={studyData.now} onNavigate={onSectionChange}
              onResumeExam={onResumeExam} onStartPractice={onStartPractice} onOpenLatestResult={onOpenLatestResult} />
          )}

          {section === 'practice' && (
            <div className="space-y-4">
              {(questionMode === 'mock' || !practiceQuery.has('bundle')) && (
                <header className="prep-page-title flex flex-wrap items-end justify-between gap-3">
                  {questionMode === 'mock'
                    ? <div><h2>Practice</h2><p>Review important questions or take a timed mock for {exam.name}.</p></div>
                    : <div><h2>Important questions</h2><p>{exam.name} · Review questions one by one or attempt a whole subject.</p></div>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="prep-secondary"
                      onClick={() => onSectionChange('practice', exam.id, questionMode === 'mock' ? '?questions=saved' : '')}>
                      <Bookmark size={16} aria-hidden="true" /> {questionMode === 'mock' ? 'Important questions' : 'Back to mock tests'}
                    </button>
                    {onReviewMistakes && <button type="button" className="prep-secondary" onClick={onReviewMistakes}>Review mistakes</button>}
                  </div>
                </header>
              )}
              {questionMode !== 'mock' ? (
                <QuestionBankPractice kind={questionMode} examId={exam.id} subjects={dbSubjects}
                  frequency={frequency} bookmarkStatus={bookmarkStatus}
                  questions={dbQuestions} review={studyProgress.review} bankStatus={questionBankStatus}
                  query={practiceQuery} onNavigate={search => onSectionChange('practice', exam.id, search)}
                  onStartPractice={onStartPractice} />
              ) : <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(12rem,15rem)]">
                <details className="prep-surface xl:hidden">
                  <summary className="cursor-pointer p-3 text-sm font-semibold text-ink">Filter by subject</summary>
                  <div className="px-2 pb-2">{subjectFilters}</div>
                </details>
                <ExamPrepTestsView key={lastGeneratedId} exam={exam}
                  resumeTestId={resumeTestId} onResumeExam={onResumeExam}
                  tests={publishedTests} attempts={examHistory} loading={loadingDb} historyError={historyError}
                  loadError={testLoadError} onSelectAll={() => setSelectedSubjectIds(['all'])}
                  selectedSubjectIds={selectedSubjectIds} isAllSelected={isAllSelected} dbSubjects={dbSubjects}
                  onLaunchExam={onLaunchExam} onReviewAttempt={onReviewAttempt}
                  onOpenGenerateModal={sourceTest => setGeneration({ sourceTest })}
                  onDeleteTest={handleDeleteTest} canDeleteTest={test => test.isPrivate || currentUser.role === 'admin'} />
                <div className="hidden xl:block">{subjectFilters}</div>
              </div>}
            </div>
          )}

          {section === 'pyq' && <PyqPapers key={exam.id} exam={exam} accountId={currentUser.id} onLaunchExam={onLaunchExam}
            attempts={examHistory} onReviewAttempt={onReviewAttempt} resumeTestId={resumeTestId} onResumeExam={onResumeExam} />}

          {section === 'library' && <ResourceLibrary key={exam.id + ':' + librarySearch} active examId={exam.id} examName={exam.name} />}

          {section === 'progress' && (
            <div className="space-y-4">
              <header className="prep-page-title flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2>Progress</h2>
                  <p>{progressTotals.missingSkips ? 'Recorded questions' :
                    (progressTotals.attempted + progressTotals.skipped).toLocaleString() +
                    (progressTotals.attempted + progressTotals.skipped === 1 ? ' question' : ' questions')} across mocks, PYQs and practice</p>
                </div>
                <button type="button" className="prep-secondary" onClick={() => { setActiveTool('tutor'); onSectionChange('tools'); }}>
                  <MessageSquare size={16} aria-hidden="true" /> Ask the AI Tutor
                </button>
              </header>
              <dl className="metric-strip grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="Question progress">
                {progressCards.map(([label, value, Icon, tone]) => (
                  <div key={label} className="prep-stat" data-tone={tone}>
                    <dt><Icon size={18} aria-hidden="true" /> {label}</dt>
                    <dd>{typeof value === 'number' ? value.toLocaleString() : value}</dd>
                  </div>
                ))}
              </dl>
              <div className="space-y-1.5 text-sm text-body">
                {progressTotals.unscored > 0 && <p>{progressTotals.unscored.toLocaleString()} answers have no saved score. Correct, wrong and accuracy use scored answers only.</p>}
                {progressTotals.missingSkips > 0 && <p>Some older sessions have no skip count. Only recorded skips are shown.</p>}
                <details>
                  <summary className="w-fit cursor-pointer py-1 font-semibold text-brand">How Progress is calculated</summary>
                  <div className="mt-1 space-y-1">
                    <p>Each submission counts once, including retakes. Unanswered questions count as skipped. Question bank coverage counts each question just once.</p>
                    <p>Accuracy is correct answers divided by scored attempts. Skips and negative marks don’t affect it.</p>
                    <p>Average time uses all questions in timed sessions, including skips. In practice, each timer stops when you check or skip.</p>
                    {progressTotals.timedQuestions > 0 && <p className="font-semibold tabular-nums">
                      {formatTime(progressTotals.seconds)} total (min:sec) · {progressTotals.timedQuestions.toLocaleString()} timed questions
                    </p>}
                    {progressTotals.averageMockSeconds != null && <p>Average time per mock {formatTime(progressTotals.averageMockSeconds)}</p>}
                  </div>
                </details>
              </div>
              {questionBankStatus === 'ready' && <QuestionCoverageRing covered={coverage.covered} total={dbQuestions.length} accuracy={progressTotals.accuracy} />}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="prep-secondary" onClick={() => setShowSubjectAnalytics(true)}>Subject analytics</button>
                {examHistory[0] && <button type="button" className="prep-secondary" onClick={() => onReviewAttempt(examHistory[0])}>View last attempted paper</button>}
              </div>
              <PrepPerformanceAnalysis analysis={prepPerformance} />
            </div>
          )}

          {section === 'leaderboard' && (
            <div className="mx-auto max-w-3xl space-y-4">
              <button type="button" className="prep-secondary" onClick={() => onSectionChange('progress', exam.id)}>Back to Progress</button>
              <PrepRewards examName={exam.name} data={rewards} error={rewardError} onRefresh={refreshRewards} />
            </div>
          )}

          {section === 'tools' && (
            <div className="space-y-4">
              <header className="prep-page-title"><h2>Study Tools</h2><p>Plan your study time, review saved questions, or work through a doubt.</p></header>
              <div className="grid items-start gap-3 md:grid-cols-[14rem_minmax(0,1fr)]">
                <div role="group" aria-label="Choose a study tool" className="prep-surface prep-tools-menu">
                  {studyTools.map(({ id, label, icon: Icon }) => (
                    <button key={id} type="button" aria-pressed={activeTool === id} aria-controls="study-tool-content"
                      onClick={() => setActiveTool(id)}><Icon size={18} aria-hidden="true" />{label}</button>
                  ))}
                </div>
                <div id="study-tool-content" className="min-w-0">{studyToolContent}</div>
              </div>
              {overview && <details className="prep-surface p-4 text-sm">
                <summary className="cursor-pointer font-semibold">{overview.heading || overview.dashboard?.heading || exam.name}</summary>
                <p className="mt-2 whitespace-pre-wrap">{overview.summary || overview.dashboard?.summary}</p>
                {exam.schemeUrl && <a href={exam.schemeUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold underline">Official SSC exam scheme</a>}
              </details>}
            </div>
          )}
        </div>
      </main>

      <CoinLeaderboardSidebar examName={exam.name} open={showLeaderboard} onClose={() => setShowLeaderboard(false)}
        data={rewards} error={rewardError} onRefresh={refreshRewards} />

      {/* 4. Subject-Wise Detailed Analytics Modal */}
      <SubjectAnalyticsModal
        examName={exam.name}
        isOpen={showSubjectAnalytics}
        onClose={() => setShowSubjectAnalytics(false)}
        subjectAnalytics={subjectAnalytics}
        prepPerformance={prepPerformance}
        bestSubject={bestSubject}
        focusSubject={focusSubject}
        attemptedSubjectIds={attemptedSubjectIds}
        accuracy={mockTotals.accuracy}
        totalCorrect={mockTotals.correct}
        totalAttempted={mockTotals.attempted}
      />

      {/* 5. Generate Exam for Attempt Modal */}
      <GenerateExamModal
        key={generation ? selectedSubjectIds.join(',') : 'closed'}
        exam={exam}
        isOpen={Boolean(generation)}
        sourceTest={generation?.sourceTest}
        bankStatus={questionBankStatus}
        onClose={() => setGeneration(null)}
        selectedSubjectIds={selectedSubjectIds}
        isAllSelected={isAllSelected}
        questionsPool={dbQuestions}
        recentPracticeRuns={studyProgress.topicRuns}
        isAdmin={currentUser.role === 'admin'}
        subjects={dbSubjects}
        onTestGenerated={handleTestGenerated}
        onLaunchExam={onLaunchExam}
      />
    </div>
  );
}
