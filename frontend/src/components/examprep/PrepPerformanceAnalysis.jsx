import React from 'react';
import { BarChart3, Target } from 'lucide-react';
import { formatTime } from '../../utils/helpers';

export default function PrepPerformanceAnalysis({ analysis, showWeakTopics = true }) {
  const { weakTopics, papers } = analysis;
  const scoreChange = papers.length === 2 ? papers[0].overallPercentage - papers[1].overallPercentage : null;

  return (
    <div className={showWeakTopics ? 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]' : undefined}>
      {showWeakTopics && <section aria-label="Weak topics" className="min-w-0 space-y-2 rounded-2xl border border-sand-300 bg-white p-3.5 sm:p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Target className="h-4 w-4 text-teal-800" /> Weak topics</h2>
        {weakTopics.length === 0 ? (
          <p className="text-xs text-slate-300">Topics appear here after a wrong or skipped answer on a topic-tagged question.</p>
        ) : (
          <ul className="space-y-1.5">
            {weakTopics.slice(0, 3).map(topic => (
              <li key={topic.key} className="rounded-lg bg-cream-50 p-2.5 text-xs">
                <p className="break-words font-semibold">{topic.topic}</p>
                {topic.subjectName && <p className="break-words text-slate-300">{topic.subjectName}</p>}
                <p className="mt-1 text-slate-200">{topic.wrong} wrong · {topic.skipped} skipped · {topic.correct} correct</p>
              </li>
            ))}
          </ul>
        )}
      </section>}
      <section aria-label="Last two mock papers" className="min-w-0 space-y-2 rounded-2xl border border-sand-300 bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold"><BarChart3 className="h-4 w-4 text-teal-800" /> Last two mock papers</h2>
          {scoreChange !== null && <p className="text-xs font-semibold text-teal-900">
            {scoreChange === 0 ? 'Same score percentage' : (scoreChange > 0 ? '+' : '−') + Math.abs(scoreChange) + ' percentage points'}
          </p>}
        </div>
        {papers.length < 2 && <p className="text-xs text-slate-300">{papers.length ? 'Complete one more mock to compare results.' : 'Complete a mock exam to see its analysis here.'}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {papers.map((paper, index) => (
            <article key={paper.id} className="min-w-0 space-y-2 rounded-xl border border-sand-300 bg-cream-50 p-2.5 text-xs">
              <p className="font-semibold text-teal-900">{index === 0 ? 'Latest paper' : 'Previous paper'}
                {paper.completedAt > 0 && <span className="font-normal"> · {new Date(paper.completedAt).toLocaleDateString()}</span>}
              </p>
              <h3 className="break-words font-semibold">{paper.title}</h3>
              <p className="text-sm font-bold">{paper.earnedMarks} / {paper.maximumMarks} marks · {paper.overallPercentage}%</p>
              <p>{paper.correctCount} correct · {paper.incorrectCount} wrong · {paper.unattemptedCount} skipped</p>
              <p>Accuracy {paper.accuracyPercentage}% · Time {formatTime(paper.duration)}</p>
              <p>Time on wrong answers {formatTime(paper.wrongTime)} · Penalty {paper.penalty} marks</p>
              {paper.timedOut && <p className="font-semibold text-amber-900">Submitted when time expired</p>}
              {paper.topics.length > 0 && (
                <details>
                  <summary className="cursor-pointer py-1 font-semibold text-teal-900">Topic breakdown</summary>
                  <ul className="mt-1 space-y-1.5 border-t border-sand-300 pt-1.5">
                    {paper.topics.map(topic => (
                      <li key={topic.key} className="break-words">
                        <strong>{topic.topic}</strong>{topic.subject && ' · ' + topic.subject}<br />
                        {topic.correct} correct · {topic.wrong} wrong · {topic.skipped} skipped · {formatTime(topic.time)}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
