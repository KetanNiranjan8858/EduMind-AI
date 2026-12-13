import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Bookmark, CheckCircle2, ClipboardList, Coins, ListChecks, MessageSquare, Target, Trophy, XCircle } from 'lucide-react';
import { sendChatMessage, fetchCoinLeaderboard, fetchExamDashboard, fetchExamPrepSubjects, fetchExamPrepTests, deleteExamPrepTest } from '../utils/api';
import { useAdminPasswordConfirmation } from './admin/AdminPasswordConfirmation';
import DashboardHeader from './DashboardHeader';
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
import GatePaperPicker, { availableGatePapers } from './examprep/GatePaperPicker';
import './examprep/ExamPrepLayout.css';
import ResourceLibrary from './examprep/ResourceLibrary';
import { summarizeExamSubjects } from '../utils/helpers';
import { isPerformanceQuestion, prepCoachingContext } from '../utils/prepPerformance';
import { questionProgressTotals } from '../utils/dailyActivity';
import { studyQuestionKey } from '../utils/studyProgress';
import PrepRewards, { QuestionCoverageRing } from './examprep/PrepRewards';
import QuestionProgressTable, { questionCoverage } from './examprep/QuestionProgressTable';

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
  practiceActivity,
  section = 'overview',
  librarySearch = '',
  onSectionChange,
  onOpenAccount,
  onLaunchExam,
  onReviewAttempt,
  onStartPractice,
  studyProgress,
  prepPerformance,
  dbQuestions,
  questionBankStatus,
  studyTasks,
  onToggleBookmark,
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
  const [loadingDb, setLoadingDb] = useState(true);
  const [overview, setOverview] = useState(null);
  const [rewards, setRewards] = useState(null);
  const [rewardError, setRewardError] = useState('');
  const [rewardRefresh, setRewardRefresh] = useState(0);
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

  useEffect(() => {
    if (section === 'progress' && new URLSearchParams(librarySearch).get('view') === 'leaderboard') {
      document.getElementById('coin-leaderboard')?.scrollIntoView({ block: 'start' });
    }
  }, [section, librarySearch]);

  // Handle test created from modal
  function handleTestGenerated(newTest) {
    const test = { ...newTest, title: newTest.title || newTest.quizTitle };
    setPublishedTests((prev) => [test, ...prev.filter((item) => item.id !== test.id)]);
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
    Promise.allSettled([
      fetchExamPrepSubjects(exam.id), fetchExamPrepTests(exam.id),
      fetchExamDashboard(exam.id)
    ]).then(([subjects, tests, content]) => {
      if (!active) return;
      if (subjects.status === 'fulfilled' && subjects.value.subjects?.length) {
        setDbSubjects(exam.subjects.map(subject => ({
          ...subject, ...subjects.value.subjects.find(saved => saved.id === subject.id)
        })));
      }
      if (content.status === 'fulfilled') setOverview(content.value?.dashboard || null);
      if (tests.status === 'fulfilled') setPublishedTests(tests.value.tests || []);
      setLoadingDb(false);
    });
    return () => { active = false; };
  }, [exam]);

  // Left Sidebar: Checkbox selection of subjects (Default: ['all'])
  const [selectedSubjectIds, setSelectedSubjectIds] = useState(['all']);
  const practiceQuery = new URLSearchParams(librarySearch);
  const requestedBank = practiceQuery.get('questions');
  const questionMode = ['important', 'pyq', 'saved'].includes(requestedBank) ? requestedBank : 'mock';

  // Modal State: Subject-wise Detailed Analytics Modal
  const [showSubjectAnalytics, setShowSubjectAnalytics] = useState(false);

  // Modal State: Generate Custom Exam for Attempt Modal
  const [showGenerateModal, setShowGenerateModal] = useState(false);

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

  const totalAttempted = useMemo(() => {
    return examHistory.reduce((sum, h) => sum + (Number(h.attempted_count) || 0), 0);
  }, [examHistory]);

  const totalCorrect = useMemo(() => {
    return examHistory.reduce((sum, h) => sum + (Number(h.correct_count) || 0), 0);
  }, [examHistory]);

  const subjectProgress = useMemo(() => summarizeExamSubjects(examHistory), [examHistory]);
  const studyData = useStudentStudyData(dbQuestions, dbSubjects, subjectProgress, studyProgress);
  const attemptedSubjectIds = new Set(dbSubjects.filter(subject => subjectProgress.has(subject.id)).map(subject => subject.id));

  const accuracy =
    totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  // Detailed Subject-Wise Analytics Breakdown
  const subjectAnalytics = useMemo(() => {
    return dbSubjects.filter((s) => s.id !== 'all').map((subject) => {
      const { attempted = 0, correct = 0, timeSeconds = 0, attemptsCount = 0 } = subjectProgress.get(subject.id) || {};
      const incorrect = attempted - correct;

      const subjAccuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
      const avgTime = attempted > 0 ? Math.round(timeSeconds / attempted) : 0;

      const bankQuestionsCount = subject.questionCount ?? 0;

      let status = 'Not Attempted';
      let statusColor = 'slate';
      if (attemptsCount > 0) {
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
  }, [dbSubjects, subjectProgress]);

  const { focusSubject, bestSubject } = useMemo(() => {
    const subjectsWithAnswers = subjectAnalytics.filter(subject => subject.attempted > 0)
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

  const subjectBank = dbQuestions.filter(question => isAllSelected || selectedSubjectIds.includes(question.subjectId));
  const pyqPapers = useMemo(() => availableGatePapers(dbQuestions), [dbQuestions]);
  const pyqYears = [...new Set(pyqPapers.map(({ year }) => year))];
  const requestedYear = Number(practiceQuery.get('year'));
  const pyqYear = pyqYears.includes(requestedYear) ? requestedYear : null;
  const pyqSets = pyqPapers.filter(paper => paper.year === pyqYear).map(paper => paper.set);
  const requestedSet = practiceQuery.get('set');
  const pyqSet = pyqSets.includes(requestedSet) ? requestedSet : null;
  const filteredBank = subjectBank.filter(question => questionMode === 'saved'
    ? studyProgress.review[studyQuestionKey(question)]?.bookmarked : question.important);
  const coverage = useMemo(() => questionCoverage(dbQuestions, examHistory, practiceActivity || [],
    studyProgress.topicRuns || [], rewards?.answered || []), [dbQuestions, examHistory, practiceActivity, studyProgress.topicRuns, rewards]);
  const progressTotals = questionProgressTotals(examHistory, practiceActivity || [], studyProgress);
  const progressCards = [
    ['Questions attempted', progressTotals.attempted, ListChecks, 'attempted'],
    ['Correct', progressTotals.correct, CheckCircle2, 'correct'],
    ['Wrong', progressTotals.wrong, XCircle, 'wrong'],
    ['Accuracy', progressTotals.accuracy === null ? '—' : progressTotals.accuracy + '%', Target, 'accuracy']
  ];
  const subjectFilters = <ExamPrepSubjectSidebar className="w-full"
    subjects={dbSubjects} isAllSelected={isAllSelected} selectedSubjectIds={selectedSubjectIds}
    onToggleSubject={handleToggleSubject} onSelectAll={() => setSelectedSubjectIds(['all'])}
    onClearAll={() => setSelectedSubjectIds([])} allSubjectIds={allSubjectIds} />;

  function selectPaper(year, set) {
    const params = new URLSearchParams({ questions: 'pyq', year });
    if (set) params.set('set', set);
    onSectionChange('practice', exam.id, '?' + params);
  }

  const pyqFilter = (
    <select aria-label="PYQ year" className="prep-pyq-filter" value={questionMode === 'pyq' ? (pyqYear || '') : ''}
      disabled={!pyqYears.length} onChange={event => selectPaper(event.target.value)}>
      <option value="" disabled>{questionMode === 'pyq' ? 'Choose a year' : 'PYQs by year'}</option>
      {pyqYears.map(year => <option key={year} value={year}>{year} PYQs</option>)}
    </select>
  );

  const studyToolContent = activeTool === 'tasks' ? <StudyTaskList {...studyTasks} />
    : activeTool === 'tutor' ? (
      <ExamPrepAiSidebar examName={exam.name} tutorPrompts={exam.tutorPrompts}
        className="w-full min-h-[29rem] lg:max-h-[70dvh]"
        chatMessages={chatMessages} chatInput={chatInput} onChangeChatInput={setChatInput}
        onKeyDownChatInput={handleChatKeyDown} onSendMessage={handleSendChatMessage} onClearChat={handleClearChat}
        isAiThinking={isAiThinking} chatEndRef={chatEndRef}
        hasPerformanceData={prepPerformance.papers.length > 0 || prepPerformance.weakTopics.length > 0}
        focusSubject={focusSubject} bestSubject={bestSubject} accuracy={accuracy} totalAttempted={totalAttempted} />
    ) : (
      <div className="prep-surface">
        <StudyToolsSidebar key={activeTool} activeTool={activeTool} questions={dbQuestions} studyData={studyData}
          progress={studyProgress} topicMistakes={prepPerformance.weakTopics} tests={publishedTests} attempts={examHistory}
          onStartPractice={onStartPractice} onLaunchExam={onLaunchExam} onToggleBookmark={onToggleBookmark} />
      </div>
    );

  return (
    <div className={`exam-prep-frame prep-dashboard h-dvh overflow-hidden font-sans text-slate-100${section === 'overview' ? ' prep-dashboard-overview' : ''}`}>
      <DashboardHeader examName={exam.name} onHome={onReturnHome} user={currentUser} streak={studyStreak}
        onAccount={onOpenAccount} switchPath="/studio" onSwitch={onReturnToStudio}
        accountMenu={<ExamPrepNavigation examId={exam.id} section={section} onSectionChange={onSectionChange} mobile />}>
        <button type="button" className="prep-coin-button" data-tooltip="Coins · Leaderboard" aria-label={(rewards?.coins ?? 0) + ' coins. Open leaderboard'}
          onClick={() => {
            if (section === 'progress') document.getElementById('coin-leaderboard')?.scrollIntoView({ block: 'start' });
            else onSectionChange('progress', exam.id, '?view=leaderboard');
          }}>
          <Coins size={16} aria-hidden="true" />{rewards?.coins?.toLocaleString() ?? '—'}
        </button>
      </DashboardHeader>
      <ExamPrepNavigation examId={exam.id} section={section} onSectionChange={onSectionChange} />

      <main key={section} id={'examprep-' + section} className="prep-main min-w-0 min-h-0 overflow-y-auto">
        <div className="prep-shell">
          {section === 'overview' && (
            <StudyOverview exam={exam} announcement={overview?.announcement} questions={dbQuestions} bankStatus={questionBankStatus}
              analysis={prepPerformance} attempts={examHistory} activity={practiceActivity}
              progress={studyProgress} now={studyData.now} onNavigate={onSectionChange}
              onResumeExam={onResumeExam} onStartPractice={onStartPractice} onOpenLatestResult={onOpenLatestResult} />
          )}

          {section === 'practice' && (
            <div className="space-y-4">
              <header className="prep-page-title flex flex-wrap items-end justify-between gap-3">
                <div><h2>Practice</h2><p>Attempt a full PYQ paper, review important questions, or take a timed mock for {exam.name}.</p></div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="prep-secondary"
                    onClick={() => onSectionChange('practice', exam.id, questionMode === 'saved' ? '' : '?questions=saved')}>
                    <Bookmark size={16} aria-hidden="true" /> {questionMode === 'saved' ? 'Back to mock tests' : 'Important questions'}
                  </button>
                  {onReviewMistakes && <button type="button" className="prep-secondary" onClick={onReviewMistakes}>Review mistakes</button>}
                </div>
              </header>
              {questionMode === 'pyq' ? (
                <GatePaperPicker year={pyqYear} sets={pyqSets} selectedSet={pyqSet} yearFilter={pyqFilter}
                  bankStatus={questionBankStatus} onSetChange={set => selectPaper(pyqYear, set)}
                  onBack={() => onSectionChange('practice', exam.id)}
                  onLaunch={quiz => { handleTestGenerated(quiz); onLaunchExam(quiz); }} />
              ) : <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(12rem,15rem)]">
                <details className="prep-surface xl:hidden">
                  <summary className="cursor-pointer p-3 text-sm font-semibold text-teal-900">Filter by subject</summary>
                  <div className="px-2 pb-2">{subjectFilters}</div>
                </details>
                {questionMode === 'mock' ? <ExamPrepTestsView exam={exam}
                  tests={publishedTests} attempts={examHistory} loading={loadingDb}
                  selectedSubjectIds={selectedSubjectIds} isAllSelected={isAllSelected} dbSubjects={dbSubjects}
                  onLaunchExam={onLaunchExam} onReviewAttempt={onReviewAttempt} onOpenGenerateModal={() => setShowGenerateModal(true)}
                  onDeleteTest={handleDeleteTest} canDeleteTest={test => test.isPrivate || currentUser.role === 'admin'}
                  pyqFilter={pyqFilter} />
                  : <QuestionBankPractice key={JSON.stringify([questionMode, selectedSubjectIds])} kind={questionMode}
                      questions={filteredBank} bankStatus={questionBankStatus} onStartPractice={onStartPractice} />}
                <div className="hidden xl:block">{subjectFilters}</div>
              </div>}
            </div>
          )}

          {section === 'library' && <ResourceLibrary key={librarySearch} active examId={exam.id} examName={exam.name} />}

          {section === 'progress' && (
            <div className="space-y-4">
              <header className="prep-page-title flex flex-wrap items-end justify-between gap-3">
                <div><h2>Progress</h2><p>See what to revisit and how your recent papers compare.</p></div>
                <button type="button" className="prep-secondary" onClick={() => { setActiveTool('tutor'); onSectionChange('tools'); }}>
                  <MessageSquare size={16} aria-hidden="true" /> Ask the AI Tutor
                </button>
              </header>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3" aria-label="All-time question progress">
                {progressCards.map(([label, value, Icon, tone]) => (
                  <div key={label} className="prep-progress-card" data-tone={tone}>
                    <dt><Icon size={18} aria-hidden="true" /> {label}</dt>
                    <dd>{typeof value === 'number' ? value.toLocaleString() : value}</dd>
                  </div>
                ))}
              </dl>
              {progressTotals.unscored > 0 && <p className="text-xs">{progressTotals.unscored.toLocaleString()} older attempts have no saved scores. Correct, wrong, and accuracy use scored answers.</p>}
              {questionBankStatus === 'ready' && <div className="grid min-w-0 items-start gap-3 xl:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
                <QuestionCoverageRing covered={coverage.covered} total={dbQuestions.length} accuracy={progressTotals.accuracy} />
                <QuestionProgressTable rows={coverage.rows} />
              </div>}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="prep-secondary" onClick={() => setShowSubjectAnalytics(true)}>Subject analytics</button>
                {examHistory[0] && <button type="button" className="prep-secondary" onClick={() => onReviewAttempt(examHistory[0])}>View last attempted paper</button>}
              </div>
              <PrepRewards data={rewards} error={rewardError} onRefresh={() => setRewardRefresh(value => value + 1)} />
              <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)]">
                <div className="prep-surface">
                  <StudyToolsSidebar activeTool="subject-progress" questions={dbQuestions} studyData={studyData}
                    progress={studyProgress} topicMistakes={prepPerformance.weakTopics} tests={publishedTests} attempts={examHistory}
                    onToggleBookmark={onToggleBookmark} />
                </div>
                <PrepPerformanceAnalysis analysis={prepPerformance} showWeakTopics={false} />
              </div>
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
                <summary className="cursor-pointer font-semibold">{overview.heading}</summary>
                <p className="mt-2 whitespace-pre-wrap">{overview.summary}</p>
                {exam.schemeUrl && <a href={exam.schemeUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold underline">Official SSC exam scheme</a>}
              </details>}
            </div>
          )}
        </div>
      </main>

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
        accuracy={accuracy}
        totalCorrect={totalCorrect}
        totalAttempted={totalAttempted}
      />

      {/* 5. Generate Exam for Attempt Modal */}
      <GenerateExamModal
        key={showGenerateModal ? selectedSubjectIds.join(',') : 'closed'}
        exam={exam}
        isOpen={showGenerateModal}
        onClose={() => setShowGenerateModal(false)}
        selectedSubjectIds={selectedSubjectIds}
        isAllSelected={isAllSelected}
        questionsPool={dbQuestions}
        recentPracticeRuns={studyProgress.topicRuns}
        subjects={dbSubjects}
        onTestGenerated={handleTestGenerated}
        onLaunchExam={onLaunchExam}
      />
    </div>
  );
}
