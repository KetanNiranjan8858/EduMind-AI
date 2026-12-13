import React from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, CalendarCheck, CalendarDays, CircleHelp, FileText, Flame, Layers, ListChecks, Play, Rocket, Sparkles, Star, Target, TrendingUp, Trophy } from 'lucide-react';
import { examPrepPath } from '../../data/examTracks';
import { overviewQuestionActivity } from '../../utils/dailyActivity';
import { pickPracticeQuestions, questionTopicKey, studyQuestionKey } from '../../utils/studyProgress';
import { followAppLink } from '../LandingPage';

const dailyGoal = 10;
const number = new Intl.NumberFormat();
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const fullDay = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
const shortcuts = [
  { section: 'tools', label: 'Study Tools', detail: 'Plan study time, review bookmarks, or ask the AI tutor.', icon: CalendarCheck },
  { section: 'library', label: 'Study Library', detail: 'Find notes and previous-year question books by subject.', icon: BookOpen },
  { section: 'progress', label: 'My progress', detail: 'Review weak topics and compare your latest mock papers.', icon: TrendingUp }
];

function IconTile({ icon: Icon }) {
  return <span className="overview-icon"><Icon size={21} aria-hidden="true" /></span>;
}

function Metric({ icon, label, value, detail }) {
  return (
    <div className="prep-surface overview-metric">
      <IconTile icon={icon} />
      <div className="overview-metric-content">
        <dt>{label}</dt>
        <dd><strong>{value}</strong>{detail}</dd>
      </div>
    </div>
  );
}

function PerformanceTrend({ days }) {
  const largest = Math.max(10, ...days.map(day => day.attempted));
  const magnitude = 10 ** Math.floor(Math.log10(largest / 5));
  const step = [1, 2, 5, 10].map(value => value * magnitude).find(value => value >= largest / 5);
  const maximum = step * 5;
  return (
    <section className="prep-surface overview-panel" aria-labelledby="overview-trend-title">
      <header className="overview-section-heading">
        <IconTile icon={TrendingUp} />
        <div>
          <h2 id="overview-trend-title">Performance Trend <span>(Last 7 Days)</span></h2>
          <p>Questions attempted per day</p>
        </div>
      </header>
      <div className="overview-chart">
        <div className="overview-chart-axis" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => <span key={index}>{maximum - index * step}</span>)}
        </div>
        <ol className="overview-chart-days" aria-label="Questions attempted by day">
          {days.map(({ date, attempted }) => (
            <li key={date.toDateString()} title={fullDay.format(date) + ' · ' + number.format(attempted) + ' attempted'}>
              <span className="sr-only">{fullDay.format(date)}, {attempted} questions attempted</span>
              <span className="overview-chart-track" aria-hidden="true">
                <span className="overview-chart-bar" style={{ '--bar-size': (attempted / maximum * 100) + '%' }}
                  data-small={attempted / maximum < .22}>
                  <span>{number.format(attempted)}</span>
                </span>
              </span>
              <span className="overview-chart-day" aria-hidden="true">{weekday.format(date)}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function revisionTopics(review) {
  const topics = new Map();
  for (const entry of review) {
    if (!entry.scheduled || !entry.question) continue;
    const key = questionTopicKey(entry.question.subjectId, entry.question.topic);
    if (!key) continue;
    topics.set(key, (topics.get(key) ?? true) && entry.missed === false);
  }
  return { total: topics.size, completed: [...topics.values()].filter(Boolean).length };
}

export default function StudyOverview({ exam, content, questions, analysis, bankStatus, attempts, activity,
  progress, review, now, streak, onNavigate, onOpenRevision, onResumeExam, onStartPractice, onOpenLatestResult }) {
  const { days, today, total, weekTotal } = overviewQuestionActivity(attempts, activity, progress, new Date(now));
  const { weakTopics, papers } = analysis;
  const [latest, previous] = papers;
  const scoreChange = previous ? latest.overallPercentage - previous.overallPercentage : null;
  const revision = revisionTopics(review);
  const important = questions.filter(question => question.important);

  const questionPools = new Map();
  for (const question of questions) {
    const key = questionTopicKey(question.subjectId, question.topic);
    if (!key) continue;
    if (!questionPools.has(key)) questionPools.set(key, { key, topic: question.topic.trim(), pool: [] });
    questionPools.get(key).pool.push(question);
  }
  const orderedTopics = new Map();
  for (const topic of weakTopics) {
    const group = questionPools.get(topic.key);
    if (group) orderedTopics.set(topic.key, { ...group, missedKeys: topic.missedKeys });
  }
  const answered = new Set((progress.topicRuns || []).flatMap(run =>
    run.outcomes.filter(outcome => outcome.result === 'correct').map(outcome => outcome.key)));
  const fresh = questions.filter(question => !answered.has(studyQuestionKey(question)));
  const bestAvailable = fresh.length ? fresh : questions;
  for (const question of bestAvailable) {
    const key = questionTopicKey(question.subjectId, question.topic);
    const group = questionPools.get(key);
    if (group && !orderedTopics.has(key)) orderedTopics.set(key, group);
  }
  const recommendations = [...orderedTopics.values()].slice(0, 2);
  const first = recommendations[0];
  const loading = bankStatus === 'loading';

  function startTopic({ topic, pool, missedKeys }, size = 5) {
    const missed = new Set(missedKeys ?? []);
    const retry = pool.filter(question => missed.has(studyQuestionKey(question))).slice(0, size);
    const available = pool.filter(question => !missed.has(studyQuestionKey(question)));
    const selected = [...retry, ...pickPracticeQuestions(available, size - retry.length)];
    onStartPractice(selected, topic ? `${topic} Practice` : 'Quick Practice',
      { retryKeys: retry.map(studyQuestionKey) });
  }

  function startRecommended() {
    if (first) startTopic(first);
    else if (bestAvailable.length) startTopic({ pool: bestAvailable });
    else onNavigate('practice');
  }

  const goalReached = today.attempted >= dailyGoal;
  const heroDescription = onResumeExam ? 'Pick up where you left off in your mock test.'
    : first?.missedKeys?.length ? 'Revisit ' + first.topic + ', a topic you’ve missed or skipped recently.'
    : goalReached ? 'You’ve reached today’s goal. Keep practicing to build on your progress.'
      : today.attempted ? 'Practice a few more questions today to stay on track for your goal.'
        : 'Start a short practice session to make progress toward today’s goal.';
  const todayMetrics = [
    { icon: CircleHelp, label: 'Questions attempted', value: number.format(today.attempted) },
    { icon: Target, label: 'Accuracy', value: today.accuracy === null ? '—' : Math.round(today.accuracy) + '%' },
    { icon: Flame, label: 'Streak', value: streak + (streak === 1 ? ' day' : ' days') }
  ];

  return (
    <div className="prep-overview">
      <div className="overview-top">
        <section className="prep-overview-hero overview-hero" aria-labelledby="study-overview-heading">
          <div className="overview-hero-main">
            <p className="overview-eyebrow"><Target size={18} aria-hidden="true" />{exam.name}</p>
            <h2 id="study-overview-heading">{goalReached ? 'Daily goal ' : 'Keep your momentum '}
              <span>{goalReached ? 'reached' : 'going'} <Rocket aria-hidden="true" /></span>
            </h2>
            <p className="overview-hero-description">{heroDescription}</p>
            <div className="overview-hero-actions">
              <button type="button" className="prep-hero-action" onClick={onResumeExam || startRecommended}>
                {onResumeExam ? 'Resume mock' : 'Practice now'} <ArrowRight size={19} aria-hidden="true" />
              </button>
              {onOpenLatestResult && <button type="button" onClick={onOpenLatestResult} className="overview-result-link">View latest result</button>}
            </div>
          </div>
          <div className="overview-goal">
            <div><Target size={38} aria-hidden="true" /><p>Daily goal<strong>{number.format(today.attempted)} / {dailyGoal} questions</strong></p></div>
            <progress aria-label="Daily question goal" value={Math.min(today.attempted, dailyGoal)} max={dailyGoal} />
          </div>
        </section>

        <section className="prep-surface overview-today" aria-labelledby="overview-today-title">
          <h2 id="overview-today-title"><CalendarDays size={24} aria-hidden="true" />Today at a glance</h2>
          <dl>
            {todayMetrics.map(({ icon, label, value }) => (
              <div key={label}><dt><IconTile icon={icon} /><span>{label}</span></dt><dd>{value}</dd></div>
            ))}
          </dl>
        </section>
      </div>

      <dl className="overview-metrics" aria-label="Exam preparation summary">
        <Metric icon={Layers} label="Total Questions Attempted" value={number.format(total)}
          detail={<span className="overview-pill">{weekTotal > 0 && <ArrowUpRight size={15} aria-hidden="true" />}{number.format(weekTotal)} in the last 7 days</span>} />
        <Metric icon={Trophy} label="Mock Test Score" value={latest ? latest.overallPercentage + '%' : '—'}
          detail={<span className="overview-pill">{scoreChange === null ? (latest ? 'Latest mock' : 'No mocks yet')
            : (scoreChange > 0 ? '+' : '') + scoreChange + ' pts vs. last mock'}</span>} />
        <Metric icon={BookOpen} label="Revision Completion" value={revision.total ? Math.round(revision.completed / revision.total * 100) + '%' : '—'}
          detail={<button type="button" className="overview-pill overview-revision" onClick={onOpenRevision}>
            {revision.total ? revision.completed + ' / ' + revision.total + ' topics' : 'Open revision queue'}
          </button>} />
      </dl>

      <div className="overview-insights">
        <section className="prep-surface overview-panel" aria-labelledby="overview-weak-title">
          <header className="overview-section-heading">
            <IconTile icon={Target} />
            <div><h2 id="overview-weak-title">Weak Topics to Improve</h2><p>Ranked by recent mistakes and skipped answers per topic.</p></div>
          </header>
          {weakTopics.length ? (
            <ul className="overview-topic-list">
              {weakTopics.slice(0, 3).map(topic => {
                const attempted = topic.correct + topic.wrong;
                const group = questionPools.get(topic.key);
                return (
                  <li key={topic.key}>
                    <div className="overview-topic-name"><IconTile icon={ListChecks} /><div><strong>{topic.topic}</strong>
                      <small className="block">{topic.subjectName} · {topic.wrong} wrong · {topic.skipped} skipped</small>
                    </div></div>
                    <span className="overview-pill overview-topic-accuracy">{attempted ? 'Acc. ' + Math.round(topic.correct / attempted * 100) + '%' : topic.skipped + ' skipped'}</span>
                    <button type="button" className="overview-pill overview-topic-action" aria-label={(group ? 'Practice ' : 'Review ') + topic.topic}
                      onClick={() => group ? startTopic({ ...group, missedKeys: topic.missedKeys }) : onNavigate('progress')}>
                      {group ? 'Practice' : 'Review'} <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="overview-empty">Complete a practice session or mock to see which topics need more work.</p>}
        </section>
        <PerformanceTrend days={days} />
      </div>

      <section className="prep-surface flex flex-wrap items-center justify-between gap-3 p-4" aria-labelledby="overview-important-title">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile icon={Star} />
          <div>
            <h2 id="overview-important-title" className="font-bold">Important questions</h2>
            <p className="text-sm">{important.length ? important.length + ' marked for focused revision' : 'Questions marked by your exam administrator appear here.'}</p>
          </div>
        </div>
        <a className="prep-secondary" href={examPrepPath(exam.id, 'practice') + '?questions=important'}
          onClick={event => followAppLink(event, () => onNavigate('practice', exam.id, '?questions=important'))}>
          View important questions <ArrowRight size={16} aria-hidden="true" />
        </a>
      </section>

      <section className="prep-surface overview-recommended" aria-labelledby="overview-recommended-title">
        <header className="overview-section-heading">
          <IconTile icon={Sparkles} />
          <div><h2 id="overview-recommended-title">Recommended for you</h2><p>Practice selected from your question bank.</p></div>
        </header>
        {recommendations.length > 0 ? (
          <div className="overview-recommendations">
            {recommendations.map(({ key, topic, pool, missedKeys }) => {
              const difficulty = new Set(pool.map(question => question.difficulty).filter(Boolean));
              const count = Math.min(15, pool.length);
              return (
                <button key={key} type="button" className="overview-recommendation" onClick={() => startTopic({ topic, pool, missedKeys }, 15)}>
                  <IconTile icon={FileText} />
                  <span><strong>{topic}</strong><small>{count} {count === 1 ? 'question' : 'questions'}{difficulty.size ? ' · ' + (difficulty.size === 1 ? [...difficulty][0] : 'Mixed') : ''}</small></span>
                </button>
              );
            })}
          </div>
        ) : <p className="overview-empty">{loading ? 'Loading practice topics…' : 'Recommendations appear when topic questions are available.'}</p>}
        <button type="button" className="prep-primary overview-start" onClick={startRecommended}>
          <Play size={18} aria-hidden="true" /> Start Practice
        </button>
      </section>

      <nav className="overview-shortcuts" aria-label="Study shortcuts">
        {shortcuts.map(({ section, label, detail, icon }) => (
          <a key={section} className="prep-surface overview-shortcut" href={examPrepPath(exam.id, section)}
            onClick={event => followAppLink(event, () => onNavigate(section))}>
            <IconTile icon={icon} />
            <div><strong>{label}</strong><p>{detail}</p></div>
            <ArrowRight size={17} aria-hidden="true" />
          </a>
        ))}
      </nav>

      {content && <section className="prep-surface p-4 sm:p-5">
        <h2 className="text-lg font-bold">{content.heading}</h2>
        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-300">{content.summary}</p>
        {content.announcement && <p className="mt-2 whitespace-pre-wrap text-sm font-semibold">{content.announcement}</p>}
        {exam.schemeUrl && <a href={exam.schemeUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex rounded text-sm font-semibold text-teal-800 underline">Official SSC exam scheme</a>}
      </section>}
    </div>
  );
}
