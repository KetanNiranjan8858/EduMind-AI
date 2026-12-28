import React from 'react';
import { BarChart3, Target } from 'lucide-react';
import { formatPace } from '../../utils/attemptMetrics';
import { formatTime } from '../../utils/helpers';

export default function PrepPerformanceAnalysis({ analysis, showWeakTopics = true }) {
  const { weakTopics, papers } = analysis;
  const scoreChange = papers.length === 2 ? papers[0].overallPercentage - papers[1].overallPercentage : null;

  return (
    <div className={showWeakTopics ? 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]' : undefined}>
      {showWeakTopics && <section aria-label="Weak topics" className="min-w-0 space-y-2 ui-panel p-3.5 sm:p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold"><Target className="h-4 w-4 text-brand" /> Weak topics</h2>
        {weakTopics.length === 0 ? (
          <p className="text-xs text-body">Topics appear here after a wrong or skipped answer on a topic-tagged question.</p>
        ) : (
          <ul className="divide-y divide-line">
            {weakTopics.slice(0, 3).map(topic => (
              <li key={topic.key} className="py-3 text-sm">
                <p className="break-words font-semibold">{topic.topic}</p>
                {topic.subjectName && <p className="break-words text-body">{topic.subjectName}</p>}
                <p className="mt-1 text-ink">{topic.wrong} wrong · {topic.skipped} skipped · {topic.correct} correct</p>
              </li>
            ))}
          </ul>
        )}
      </section>}
      <section aria-label="Last two mock papers" className="min-w-0 space-y-2 ui-panel p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold"><BarChart3 className="h-4 w-4 text-brand" /> Last two mock papers</h2>
          {scoreChange !== null && <p className="text-xs font-semibold text-ink">
            {scoreChange === 0 ? 'Same score percentage' : (scoreChange > 0 ? '+' : '−') + Math.abs(scoreChange) + ' percentage points'}
          </p>}
        </div>
        {papers.length < 2 && <p className="text-xs text-body">{papers.length ? 'Complete one more mock to compare results.' : 'Complete a mock exam to see its analysis here.'}</p>}
        <div className="grid gap-4 divide-y divide-line sm:grid-cols-2 sm:divide-y-0">
          {papers.map((paper, index) => (
            <article key={paper.id} className="min-w-0 space-y-2 py-3 text-sm">
              <p className="font-semibold text-ink">{index === 0 ? 'Latest paper' : 'Previous paper'}
                {paper.completedAt > 0 && <span className="font-normal"> · {new Date(paper.completedAt).toLocaleDateString()}</span>}
              </p>
              <h3 className="break-words font-semibold">{paper.title}</h3>
              <p className="text-sm font-bold">{paper.earnedMarks} / {paper.maximumMarks} marks · {paper.overallPercentage}%</p>
              <progress className="study-bar" max={100} value={paper.accuracyPercentage} aria-label={paper.title + ' accuracy'} />
              <p>{paper.correctCount} correct · {paper.incorrectCount} wrong · {paper.unattemptedCount} skipped</p>
              <p>Accuracy {paper.attemptedCount ? paper.accuracyPercentage + '%' : '—'} · Time {formatTime(paper.duration)}</p>
              <p>Avg. time per question {formatPace(paper.duration && paper.totalQuestions ? Math.round(paper.duration / paper.totalQuestions) : null)}</p>
              <p>Time on wrong answers {formatTime(paper.wrongTime)} · Penalty {paper.penalty} marks</p>
              {paper.timedOut && <p className="font-semibold text-amber-ink">Submitted when time expired</p>}
              {paper.topics.length > 0 && (
                <details>
                  <summary className="cursor-pointer py-1 font-semibold text-ink">Topic breakdown</summary>
                  <ul className="mt-1 divide-y divide-line border-t border-line pt-1.5">
                    {paper.topics.map(topic => (
                      <li key={topic.key} className="break-words py-2">
                        <strong>{topic.topic}</strong>{topic.subject && ' · ' + topic.subject}<br />
                        {topic.correct} correct · {topic.wrong} wrong · {topic.skipped} skipped · {formatTime(topic.time)}
                        <progress className="study-bar" aria-label={topic.topic + ' correct answers'}
                          value={topic.correct} max={Math.max(1, topic.correct + topic.wrong + topic.skipped)} />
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
