import React from 'react';
import { ArrowUpRight, CalendarDays, ChevronDown, Clock, FileText, Play } from 'lucide-react';

export default function ChslPractice({ archive, paper, starting, onStart, attempt, onReviewAttempt }) {
  const { year, month, dates, provider } = archive;
  const { questionCount, timeLimitMinutes, marks, negativeMarks } = paper || {};
  const shiftCount = dates.reduce((count, date) => count + date.links.length, 0);
  const action = attempt ? 'Retake practice' : 'Start practice';
  return (
    <article className="prep-surface mb-3 overflow-hidden" aria-label={year + ' Tier I practice and shift papers'}>
      {paper && <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-ink">{paper.set.replace(/ \(adapted\)$/i, '')}</h3>
            <span className="rounded-full bg-wash px-2.5 py-1 text-xs font-semibold text-brand">Adapted practice</span>
          </div>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold text-ink">
            <span className="inline-flex items-center gap-1.5"><FileText size={16} aria-hidden="true" />{questionCount} questions</span>
            <span className="inline-flex items-center gap-1.5"><Clock size={16} aria-hidden="true" />{timeLimitMinutes} min</span>
            {marks != null && <span>{Number((questionCount * marks).toFixed(2))} marks</span>}
          </p>
          {marks != null && <p className="text-sm text-body">+{marks} correct · −{negativeMarks} incorrect</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="prep-primary" disabled={Boolean(starting)} onClick={onStart}
            aria-label={action + ' for SSC CHSL ' + year}>
            <Play size={15} aria-hidden="true" />{starting === paper ? 'Opening…' : action}
          </button>
          {attempt && <button type="button" className="prep-secondary" onClick={() => onReviewAttempt(attempt)}
            aria-label={'Last result for SSC CHSL ' + year + ' practice'}>Last result</button>}
        </div>
      </div>}
      <details className={paper ? 'group border-t border-line' : 'group'}>
        <summary className="flex cursor-pointer list-none items-center gap-3 bg-canvas p-4 text-brand hover:bg-wash sm:px-5 [&::-webkit-details-marker]:hidden">
          <CalendarDays size={20} className="shrink-0" aria-hidden="true" />
          <span className="flex flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="font-bold">Shift papers &amp; answer keys</span>
            <span className="text-sm">{month} {year} · {shiftCount} shifts</span>
          </span>
          <ChevronDown size={18} className="shrink-0 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="px-4 pb-2 sm:px-5">
          <p className="py-3 text-sm text-body">Choose a shift to open its paper on {provider} in a new tab.</p>
          <ul className="grid gap-x-6 lg:grid-cols-2">
            {dates.map(({ day, links }) => (
              <li key={day} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-3">
                <span className="text-sm font-semibold">{day} {month}</span>
                <div className="flex flex-wrap gap-2">
                  {links.map(({ shift, url }) => (
                    <a key={shift} href={url} target="_blank" rel="noopener noreferrer"
                      aria-label={day + ' ' + month + ' ' + year + ', shift ' + shift + ' on ' + provider + ' (new tab)'}
                      className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-wash px-2.5 text-sm font-semibold text-brand hover:bg-wash hover:underline">
                      Shift {shift}<ArrowUpRight size={14} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </article>
  );
}
