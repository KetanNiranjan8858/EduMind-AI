import React, { useMemo } from 'react';
import { ArrowRight, Bookmark, Check, ChevronRight, ClipboardList, Star } from 'lucide-react';
import { examPrepPath } from '../../data/examTracks';
import { overviewQuestionActivity } from '../../utils/dailyActivity';
import { practicePlan, practiceSet } from '../../utils/recommendations.js';
import { studyQuestionKey } from '../../utils/studyProgress';
import { followAppLink } from '../LandingPage';
import { getSubjectIcon } from './subjectIcons';
import './StudyOverview.css';

const goal = 10;
const number = new Intl.NumberFormat();
const dayName = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
const countLabel = n => number.format(n) + (n === 1 ? ' question' : ' questions');

function DailyGoal({ count }) {
  return (
    <div className="study-goal" role="img" aria-label={countLabel(count) + ' attempted today, goal ' + goal}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="53" stroke="#ffffff35" />
        <circle cx="60" cy="60" r="53" pathLength="10" stroke="#d2f6a6"
          strokeDasharray={Math.min(count, goal) + ' 10'} strokeLinecap={count ? 'round' : 'butt'} transform="rotate(-90 60 60)" />
      </svg>
      <div aria-hidden="true"><strong>{number.format(count)}<small> / {goal}</small></strong>
        <span>{count >= goal && <Check size={13} />}Daily goal</span>
      </div>
    </div>
  );
}

function Activity({ days, weekTotal }) {
  const maximum = Math.max(goal, ...days.map(day => day.attempted));
  return (
    <section className="study-panel" aria-labelledby="activity-title">
      <h2 id="activity-title">Your week</h2>
      <p>{countLabel(weekTotal)} attempted in the last 7 days</p>
      <ol className="study-chart">
        {days.map(({ date, attempted }, i) => (
          <li key={+date} aria-label={dateLabel.format(date) + ', ' + countLabel(attempted)} aria-current={i === 6 ? 'date' : undefined}>
            <div style={{ '--height': (attempted / maximum * 100) + '%' }}>
              <span>{number.format(attempted)}</span>
            </div>
            <small>{i === 6 ? 'Today' : dayName.format(date)}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function StudyOverview({ exam, announcement, questions, analysis, bankStatus, attempts, activity,
  progress, now, totals, onNavigate, onResumeExam, onStartPractice, onOpenLatestResult }) {
  const { days, today, weekTotal } = useMemo(() =>
    overviewQuestionActivity(attempts, activity, progress, new Date(now)), [attempts, activity, progress, now]);
  const { weakTopics, papers: [latest, previous] } = analysis;
  const { byTopic, suggested } = useMemo(() => practicePlan(questions, weakTopics, progress.topicRuns),
    [questions, weakTopics, progress.topicRuns]);
  const saved = questions.filter(q => progress.review[studyQuestionKey(q)]?.bookmarked).length;
  const important = questions.filter(q => q.important).length;
  const size = Math.min(5, suggested.pool.length);
  const left = goal - today.attempted;
  const heading = onResumeExam ? 'Resume your mock test' : left <= 0 ? 'Daily goal reached'
    : today.attempted ? countLabel(left) + ' to go' : 'Today’s study plan';
  const description = onResumeExam ? 'Your timer is still running. Continue from your last question.'
    : size ? (suggested.missedKeys?.length ? 'Revisit ' : 'Practice ') + (suggested.topic || 'a mix of topics') + ' with ' + countLabel(size) + '.'
      : bankStatus === 'loading' ? 'Finding practice questions…' : 'Choose a timed mock test to get started.';
  const delta = previous ? latest.overallPercentage - previous.overallPercentage : null;

  function start(group) {
    const { questions: items, retryKeys } = practiceSet(group);
    onStartPractice(items, group.topic ? group.topic + ' Practice' : 'Mixed practice', { retryKeys });
  }

  return (
    <div className="study-overview">
      <section className="study-focus" aria-labelledby="study-focus-title">
        <div className="study-copy">
          <p className="study-date">{dateLabel.format(today.date)}</p>
          <h2 id="study-focus-title">{heading}</h2>
          <p>{description}</p>
          <div className="study-actions">
            <button type="button" disabled={!onResumeExam && bankStatus === 'loading'}
              onClick={onResumeExam || (() => size ? start(suggested) : onNavigate('practice'))}>
              {onResumeExam ? 'Resume mock' : size ? 'Start practice' : 'Browse mocks'} <ArrowRight size={17} aria-hidden="true" />
            </button>
            {onOpenLatestResult && <button type="button" onClick={onOpenLatestResult}>Latest result</button>}
          </div>
        </div>
        <DailyGoal count={today.attempted} />
      </section>

      {announcement && <p className="study-notice">{announcement}</p>}

      <dl className="study-summary" aria-label="Exam preparation summary">
        <div><dt>Attempted</dt><dd>{number.format(totals.attempted)}</dd><dd>All sessions</dd></div>
        <div><dt>Accuracy</dt><dd>{totals.accuracy == null ? '—' : totals.accuracy + '%'}</dd>
          <dd>{totals.accuracy == null ? 'No scores yet' : number.format(totals.correct) + ' correct'}</dd></div>
        <div><dt>Latest mock</dt><dd>{latest ? latest.overallPercentage + '%' : '—'}</dd>
          <dd>{delta == null ? (latest ? 'First score' : 'No mocks yet') : (delta > 0 ? '+' : '') + delta + ' pts vs prior'}</dd></div>
      </dl>

      <div className="study-insights">
        <section className="study-panel" aria-labelledby="review-title">
          <h2 id="review-title">Topics to revisit</h2>
          <p>Based on recent mistakes and skipped questions</p>
          {weakTopics.length ? <ul className="study-topics">
            {weakTopics.slice(0, 3).map(topic => {
              const group = byTopic.get(topic.key);
              const Icon = getSubjectIcon(topic.subjectId);
              return <li key={topic.key}>
                <Icon size={19} aria-hidden="true" />
                <div><strong>{topic.topic}</strong><small>{[topic.subjectName, topic.wrong + ' wrong', topic.skipped + ' skipped'].filter(Boolean).join(' · ')}</small></div>
                <button type="button" aria-label={(group ? 'Practice ' : 'Review ') + topic.topic}
                  onClick={() => group ? start(group) : onNavigate('progress')}>
                  {group ? 'Practice' : 'Review'} <ChevronRight size={15} aria-hidden="true" />
                </button>
              </li>;
            })}
          </ul> : <div className="study-empty">
            <Check size={20} aria-hidden="true" />
            <strong>{totals.attempted ? 'No topics flagged' : 'No sessions yet'}</strong>
            <span>{totals.attempted ? 'Keep practicing to update your review list.' : 'Finish a practice session or mock to see your review list.'}</span>
          </div>}
        </section>
        <Activity days={days} weekTotal={weekTotal} />
      </div>

      <nav className="study-links" aria-label="Practice shortcuts">
        {[
          [ClipboardList, 'Mock tests', '', null],
          [Star, 'Recommended', '?questions=important', important],
          [Bookmark, 'Saved questions', '?questions=saved', saved]
        ].map(([Icon, label, search, count]) => (
          <a key={label} href={examPrepPath(exam.id, 'practice') + search}
            onClick={event => followAppLink(event, () => onNavigate('practice', exam.id, search))}>
            <Icon size={18} aria-hidden="true" />{label}
            {count != null && bankStatus === 'ready' && <small>{number.format(count)}</small>}
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        ))}
      </nav>
    </div>
  );
}
