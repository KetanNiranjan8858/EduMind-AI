import React, { useEffect, useState } from 'react';
import { Bookmark } from 'lucide-react';
import { pickPracticeQuestions, previousWeeklyBest, questionTopicKey, studyQuestionKey } from '../../utils/studyProgress';

const action = 'inline-flex min-h-9 items-center justify-center rounded-lg border border-sand-300 bg-white px-3 text-xs font-semibold text-teal-900 hover:bg-cream-50';

export function useStudentStudyData(questions, dbSubjects, mockProgress, progress) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const subjects = dbSubjects.filter(subject => subject.id !== 'all').map(subject => {
    const mock = mockProgress.get(subject.id);
    const practice = progress.subjects[subject.id];
    return {
      ...subject,
      attempted: (mock?.attempted || 0) + (practice?.attempted || 0),
      correct: (mock?.correct || 0) + (practice?.correct || 0)
    };
  });
  const bank = new Map(questions.map(question => [studyQuestionKey(question), question]));
  const review = Object.entries(progress.review)
    .map(([key, entry]) => ({ ...entry, key, question: bank.get(key) || entry.question }))
    .sort((a, b) => a.dueAt - b.dueAt);
  const due = review.filter(entry => entry.dueAt <= now);
  return { now, subjects, review, due };
}

export default function StudyToolsSidebar({ activeTool, questions, studyData, progress, topicMistakes, tests, attempts, onStartPractice, onLaunchExam, onToggleBookmark }) {
  const { now, subjects, review, due } = studyData;
  const bookmarks = review.filter(entry => entry.bookmarked);
  const challenge = tests.find(test => {
    if (!test.weeklyChallenge?.week || !test.questions?.length) return false;
    const start = Date.parse(test.weeklyChallenge.week + 'T00:00:00+05:30');
    return now >= start && now < start + 7 * 24 * 60 * 60 * 1000;
  });
  const priorBest = challenge ? previousWeeklyBest(challenge.weeklyChallenge.week, progress.weekly, attempts) : null;
  const challengeBest = challenge ? Math.max(
    progress.weekly[challenge.weeklyChallenge.week] ?? -1,
    ...attempts.filter(attempt => attempt.quiz_id === challenge.id).map(attempt => Number(attempt.overall_percentage) || 0)
  ) : -1;

  function practiceTopic(topic, pool) {
    const byKey = new Map(pool.map(question => [studyQuestionKey(question), question]));
    const missed = topic.missedKeys.map(key => byKey.get(key)).filter(Boolean).slice(0, 5);
    const missedKeys = new Set(missed.map(studyQuestionKey));
    const fresh = pool.filter(question => !missedKeys.has(studyQuestionKey(question)));
    onStartPractice([...missed, ...pickPracticeQuestions(fresh, 5 - missed.length)], topic.topic + ' Practice',
      { retryKeys: [...missedKeys] });
  }

  return (
    <section className="space-y-3 px-3 py-3" aria-labelledby="active-study-tool">
      <h2 id="active-study-tool" className="text-sm font-bold text-teal-900">
        {activeTool === 'revision' ? 'Revision Queue' : activeTool === 'challenge' ? 'Weekly PYQ Challenge' : 'Subject Progress Map'}
      </h2>
      {activeTool === 'revision' && (
        <>
          <p className="text-xs text-slate-300">{due.length} due · {bookmarks.length} bookmarked</p>
          {review.length > 0 ? (
            <>
              <ul className="space-y-1.5">
                {review.map(entry => (
                  <li key={entry.key} className="flex items-start justify-between gap-1.5 rounded-lg border border-sand-300 bg-white p-2 text-xs">
                    <div className="min-w-0">
                      <p className="line-clamp-2 break-words font-medium">{entry.question.question}</p>
                      <p className="mt-1 text-slate-300">{entry.dueAt <= now ? 'Due now' : 'Due ' + new Date(entry.dueAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</p>
                    </div>
                    {entry.bookmarked && (
                      <button type="button" aria-label="Remove bookmark" onClick={() => onToggleBookmark(entry.question)}
                        className="shrink-0 rounded-md p-1.5 text-teal-800 hover:bg-cream-50"><Bookmark className="h-4 w-4 fill-current" /></button>
                    )}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-1.5">
                {due.length > 0 && (
                  <button className={action} type="button" onClick={() => onStartPractice(due.slice(0, 10).map(entry => entry.question), 'Revision Queue')}>
                    Review {Math.min(10, due.length)}
                  </button>
                )}
                {bookmarks.length > 0 && (
                  <button className={action} type="button"
                    onClick={() => onStartPractice(bookmarks.slice(0, 10).map(entry => entry.question), 'Bookmarked Questions')}>
                    Practice bookmarks
                  </button>
                )}
              </div>
            </>
          ) : <p className="text-xs text-slate-300">Bookmark a question or finish a session to build your queue.</p>}
        </>
      )}
      {activeTool === 'challenge' && (
        challenge ? (
            <>
              <div className="space-y-1 text-xs text-slate-300">
                <p>{challenge.questions.length} questions · {challenge.timeLimitMinutes} min</p>
                {challengeBest >= 0 && <p>This week’s best <strong>{challengeBest}%</strong></p>}
                {priorBest != null && <p>Earlier weekly best <strong>{priorBest}%</strong></p>}
              </div>
              <button type="button" className={action} onClick={() => onLaunchExam({
                ...challenge, quizTitle: challenge.title, track: challenge.examId
              })}>{challengeBest >= 0 ? 'Retry challenge' : 'Start challenge'}</button>
            </>
        ) : <p className="text-xs text-slate-300">This week’s challenge hasn’t been published yet.</p>
      )}
      {activeTool === 'subject-progress' && (
        <>
          <section aria-labelledby="topics-to-revisit" className="space-y-2">
            <h3 id="topics-to-revisit" className="text-sm font-bold text-teal-900">Weak topics</h3>
            {topicMistakes.length ? (
              <ul className="space-y-1.5">
                {topicMistakes.slice(0, 3).map(topic => {
                  const subjectName = subjects.find(subject => subject.id === topic.subjectId)?.name || topic.subjectName;
                  const pool = onStartPractice ? questions.filter(question => questionTopicKey(question.subjectId, question.topic) === topic.key) : [];
                  const answered = topic.correct + topic.wrong;
                  return (
                    <li key={topic.key} className="space-y-1.5 rounded-lg border border-sand-300 bg-white p-2">
                      <div>
                        <p className="break-words text-xs font-bold">{topic.topic}</p>
                        {subjectName && <p className="text-[11px] text-slate-300">{subjectName}</p>}
                      </div>
                      <p className="text-xs text-slate-200">
                        <strong className={topic.wrong > 0 ? 'text-rose-800' : 'text-slate-200'}>{topic.wrong} wrong</strong> · {topic.skipped} skipped
                        {answered > 0 && ' · ' + Math.round(topic.correct * 100 / answered) + '% accuracy'}
                      </p>
                      {pool.length > 0 && (
                        <button type="button" className={action} aria-label={'Practice topic ' + topic.topic}
                          onClick={() => practiceTopic(topic, pool)}>Practice topic</button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-[11px] text-slate-300">Wrong and skipped answers on topic-tagged questions will appear here after practice.</p>}
          </section>
          <h3 className="pt-1 text-xs font-bold text-teal-900">Subject accuracy</h3>
          <ul className="space-y-1.5">
            {subjects.map(subject => {
              const pool = onStartPractice ? questions.filter(question => question.subjectId === subject.id) : [];
              const accuracy = subject.attempted < 3 ? null : Math.round(subject.correct / subject.attempted * 100);
              return (
                <li key={subject.id} className="flex items-center justify-between gap-2 rounded-lg border border-sand-300 bg-white p-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold">{subject.name}</p>
                    <p className="mt-1 text-[11px] text-slate-300">{accuracy === null ? 'Needs more practice data' : accuracy + '% correct · ' + subject.attempted + ' answered'}</p>
                    {accuracy !== null && <progress value={accuracy} max="100" aria-label={subject.name + ' accuracy'} className="mt-1 block h-1.5 w-full accent-teal-800" />}
                  </div>
                  {pool.length > 0 && <button type="button" className={action} aria-label={'Practice ' + subject.name}
                    onClick={() => onStartPractice(pickPracticeQuestions(pool), subject.name + ' Practice')}>Practice</button>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
