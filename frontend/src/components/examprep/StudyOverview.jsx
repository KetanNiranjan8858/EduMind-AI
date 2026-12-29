import React from 'react';
import { ArrowRight, ArrowUpRight, FileText, Layers, ListChecks, Play, Rocket, Sparkles, Star, Target, TrendingUp, Trophy } from 'lucide-react';
import { tierOneCount, tierTwoCount } from '../../data/cgl/papers';
import { examPrepPath } from '../../data/examTracks';
import { overviewQuestionActivity } from '../../utils/dailyActivity';
import { pickPracticeQuestions, questionTopicKey, studyQuestionKey } from '../../utils/studyProgress';
import { followAppLink } from '../LandingPage';

const dailyGoal = 10;
const number = new Intl.NumberFormat();
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const fullDay = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

function IconTile({ icon: Icon }) {
  return <span className="overview-icon"><Icon size={21} aria-hidden="true" /></span>;
}

function Metric({ icon, label, value, detail }) {
  return (
    <div className="overview-metric">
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
          <h2 id="overview-trend-title">Performance trend <span>(last 7 days)</span></h2>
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

export default function StudyOverview({ exam, announcement, banner, questions, analysis, bankStatus, attempts, activity,
  progress, now, onNavigate, onResumeExam, onStartPractice, onOpenLatestResult }) {
  const { days, today, total, weekTotal } = overviewQuestionActivity(attempts, activity, progress, new Date(now));
  const { weakTopics, papers } = analysis;
  const [latest, previous] = papers;
  const scoreChange = previous ? latest.overallPercentage - previous.overallPercentage : null;
  const importantCount = questions.filter(question => question.important).length;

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

  return (
    <div className="prep-overview">
      <div className="overview-top">
        <section className="overview-hero" aria-labelledby="study-overview-heading">
          <div className="overview-hero-main">
            <p className="overview-eyebrow"><Target size={18} aria-hidden="true" />{exam.name}</p>
            <h2 id="study-overview-heading" className="[overflow-wrap:anywhere]">
              {banner?.heading || <>{goalReached ? 'Daily goal ' : 'Keep your momentum '}
                <span>{goalReached ? 'reached' : 'going'} <Rocket aria-hidden="true" /></span></>}
            </h2>
            <p className="overview-hero-description whitespace-pre-wrap [overflow-wrap:anywhere]">{banner?.summary || heroDescription}</p>
            {banner?.summary && (onResumeExam || first?.missedKeys?.length || goalReached) &&
              <p className="mt-2 text-sm">{heroDescription}</p>}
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

        {exam.id === 'ssc_cgl' ? <section className="overview-important" aria-labelledby="cgl-archive-title">
          <header className="overview-section-heading">
            <IconTile icon={FileText} />
            <div>
              <h2 id="cgl-archive-title">Previous papers</h2>
              <p>2024–2026 · {tierOneCount} Tier I shifts and {tierTwoCount} Tier II papers</p>
            </div>
          </header>
          <a className="prep-secondary" href={examPrepPath(exam.id, 'pyq')}
            onClick={event => followAppLink(event, () => onNavigate('pyq', exam.id))}>
            Browse by shift <ArrowRight size={16} aria-hidden="true" />
          </a>
          <a className="prep-secondary" href={examPrepPath(exam.id, 'practice')}
            onClick={event => followAppLink(event, () => onNavigate('practice', exam.id))}>
            Timed mock tests <ArrowRight size={16} aria-hidden="true" />
          </a>
        </section> : <section className="overview-important" aria-labelledby="overview-important-title">
          <header className="overview-section-heading">
            <IconTile icon={Star} />
            <div>
              <h2 id="overview-important-title">Important questions</h2>
              <p>Revisit questions marked for revision.</p>
            </div>
          </header>
          <a className="prep-secondary" href={examPrepPath(exam.id, 'practice') + '?questions=important'}
            onClick={event => followAppLink(event, () => onNavigate('practice', exam.id, '?questions=important'))}>
            View important questions <ArrowRight size={16} aria-hidden="true" />
          </a>
          {importantCount > 0 && <p className="text-xs">{number.format(importantCount)} marked for revision</p>}
        </section>}
      </div>

      {announcement && <p className="prep-surface whitespace-pre-wrap px-4 py-3 text-sm font-semibold">{announcement}</p>}

      <dl className="metric-strip overview-metrics grid" aria-label="Exam preparation summary">
        <Metric icon={Layers} label="Questions attempted" value={number.format(total)}
          detail={<span className="overview-pill">{weekTotal > 0 && <ArrowUpRight size={15} aria-hidden="true" />}{number.format(weekTotal)} in the last 7 days</span>} />
        <Metric icon={Trophy} label="Mock test score" value={latest ? latest.overallPercentage + '%' : '—'}
          detail={<span className="overview-pill">{scoreChange === null ? (latest ? 'Latest mock' : 'No mocks yet')
            : (scoreChange > 0 ? '+' : '') + scoreChange + ' pts vs. last mock'}</span>} />
      </dl>

      <div className="overview-insights">
        <section className="prep-surface overview-panel" aria-labelledby="overview-weak-title">
          <header className="overview-section-heading">
            <IconTile icon={Target} />
            <div><h2 id="overview-weak-title">Topics to revisit</h2><p>Ranked by recent mistakes and skipped answers per topic.</p></div>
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

    </div>
  );
}
