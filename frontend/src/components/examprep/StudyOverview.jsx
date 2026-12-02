import React from 'react';
import { ArrowRight, BookOpen, CalendarCheck, ChartNoAxesCombined, Target } from 'lucide-react';
import { examPrepPath } from '../../data/examTracks';
import { pickPracticeQuestions, questionTopicKey, studyQuestionKey } from '../../utils/studyProgress';
import { followAppLink } from '../LandingPage';
import DailyQuestionActivity from './DailyQuestionActivity';

export default function StudyOverview({ exam, content, questions, weakTopics, bankStatus, attempts, activity,
  progress, tasks, onNavigate, onResumeExam, onStartPractice, onOpenLatestResult }) {
  const suggested = weakTopics.find(topic => questions.some(question => questionTopicKey(question.subjectId, question.topic) === topic.key));
  const answered = new Set((progress.topicRuns || []).flatMap(run => run.outcomes
    .filter(outcome => outcome.result === 'correct').map(outcome => outcome.key)));
  const unmastered = questions.filter(question => !answered.has(studyQuestionKey(question)));
  const starterPool = unmastered.length ? unmastered : questions;
  const bankQuestion = starterPool.find(question => question.topic?.trim()) || starterPool[0];
  const topicKey = suggested?.key || questionTopicKey(bankQuestion?.subjectId, bankQuestion?.topic);
  const topic = suggested?.topic || bankQuestion?.topic?.trim();
  const candidates = suggested ? questions : starterPool;
  const pool = topicKey ? candidates.filter(question => questionTopicKey(question.subjectId, question.topic) === topicKey) : candidates;
  const count = Math.min(pool.length, 5);
  const loading = bankStatus === 'loading';
  const emptyMessage = bankStatus === 'unavailable' ? 'The question bank couldn’t load. You can still browse your study resources.'
    : 'Browse your study resources while questions are added to the bank.';
  const practiceLabel = `Practice ${count} ${count === 1 ? 'question' : 'questions'}`;
  const nextTask = tasks.find(task => !task.completed);
  const shortcuts = [
    { id: 'tools', icon: CalendarCheck, title: 'Study Tools', detail: nextTask ? 'Next task: ' + nextTask.title : 'Set a task, revise bookmarks, or ask the AI tutor.' },
    { id: 'library', icon: BookOpen, title: 'Study Library', detail: 'Find notes and previous-year question books by subject.' },
    { id: 'progress', icon: ChartNoAxesCombined, title: 'My progress', detail: 'Review weak topics and compare your last two mock papers.' }
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <section aria-labelledby="study-overview-heading" className="prep-overview-hero relative overflow-hidden rounded-3xl p-5 text-white sm:p-7">
          <div className="relative z-[1] max-w-xl">
            <p className="flex items-center gap-2 text-sm font-semibold text-teal-100"><Target size={17} aria-hidden="true" />{exam.name}</p>
            <h2 id="study-overview-heading" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Continue studying</h2>
            <p className="mt-2 leading-relaxed text-teal-50">
              {onResumeExam ? 'Pick up where you left off in your mock test.'
                : suggested ? `Revisit ${topic}, a topic you’ve missed or skipped recently.`
                : count ? (topic ? `Start with ${topic} for a short practice session.` : 'Start with a short round from your question bank.')
                  : loading ? 'Loading your question bank…' : emptyMessage}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="button" className="prep-hero-action" disabled={!onResumeExam && !count && loading}
                onClick={onResumeExam || (count ? () => onStartPractice(pickPracticeQuestions(pool), topic ? `${topic} Practice` : 'Quick Practice') : () => onNavigate('library'))}>
                {onResumeExam ? 'Resume mock' : count ? practiceLabel : loading ? 'Loading practice…' : 'Open Library'} <ArrowRight size={17} aria-hidden="true" />
              </button>
              {onOpenLatestResult && <button type="button" onClick={onOpenLatestResult} className="rounded-lg px-2 py-2 text-sm font-semibold text-white underline underline-offset-4">View latest result</button>}
            </div>
          </div>
        </section>
        <DailyQuestionActivity attempts={attempts} activity={activity} progress={progress} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {shortcuts.map(({ id, icon: Icon, title, detail }) => (
          <a key={id} href={examPrepPath(exam.id, id)} onClick={event => followAppLink(event, () => onNavigate(id))} className="prep-surface prep-shortcut flex min-w-0 items-start gap-3 p-4">
            <span className="prep-shortcut-icon"><Icon size={19} aria-hidden="true" /></span>
            <div className="min-w-0 flex-1"><h3 className="font-bold text-teal-900">{title}</h3><p className="mt-1 break-words text-sm text-slate-300">{detail}</p></div>
            <ArrowRight size={16} className="mt-0.5 shrink-0 text-teal-800" aria-hidden="true" />
          </a>
        ))}
      </div>
      {content && <section className="prep-surface p-4 sm:p-5">
        <h2 className="text-lg font-bold">{content.heading}</h2>
        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-300">{content.summary}</p>
        {content.announcement && <p className="mt-2 whitespace-pre-wrap text-sm font-semibold">{content.announcement}</p>}
        <a href={exam.schemeUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex rounded text-sm font-semibold text-teal-800 underline">Official SSC exam scheme</a>
      </section>}
    </div>
  );
}
