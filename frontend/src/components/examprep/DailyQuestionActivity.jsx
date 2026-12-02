import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { todaysQuestionActivity } from '../../utils/dailyActivity';

const empty = [];

export default function DailyQuestionActivity({ attempts = empty, activity = empty, progress }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    const onFocus = () => setNow(new Date());
    window.addEventListener('focus', onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, []);
  const { attempted, accuracy } = useMemo(() => todaysQuestionActivity(attempts, activity, progress, now), [attempts, activity, progress, now]);

  return (
    <section aria-labelledby="today-question-attempts" className="prep-surface flex min-w-0 flex-col justify-center gap-3 p-4 sm:p-5">
      <h2 id="today-question-attempts" className="flex items-center gap-1.5 text-sm font-bold text-teal-900">
        <CalendarDays aria-hidden="true" className="h-4 w-4" /> Today’s question attempts
      </h2>
      <dl className="grid grid-cols-2 gap-3">
        <div><dt className="text-xs text-slate-300">Attempted</dt><dd className="mt-1 text-3xl font-bold tabular-nums text-teal-900">{attempted}</dd></div>
        <div><dt className="text-xs text-slate-300">Accuracy</dt><dd className="mt-1 text-3xl font-bold tabular-nums text-teal-900">{accuracy === null ? '—' : accuracy + '%'}</dd></div>
      </dl>
      {!attempted && <p className="text-xs text-slate-300">Finish a practice session to see today’s activity.</p>}
    </section>
  );
}
