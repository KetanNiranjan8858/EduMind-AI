import { Coins, Gift, Trophy } from 'lucide-react';

export function QuestionCoverageRing({ covered, total, accuracy }) {
  const percent = total > 0 ? 100 * covered / total : 0;
  return (
    <section className="prep-surface prep-coverage-ring px-4 py-3.5" aria-label="Exam question coverage">
      <div className="prep-coverage-gauge" style={{ '--coverage': percent + '%' }} aria-hidden="true">
        <strong>{Math.round(percent)}%</strong>
      </div>
      <div>
        <h3 className="font-bold">Question bank coverage</h3>
        <p className="text-sm"><strong>{covered.toLocaleString()} / {total.toLocaleString()}</strong> unique questions attempted</p>
        <span className="sr-only">{Math.round(percent)}% of the question bank</span>
        <p className="text-xs text-slate-300">Answer accuracy {accuracy === null ? '—' : accuracy + '%'}</p>
      </div>
    </section>
  );
}

export default function PrepRewards({ data, error, onRefresh }) {
  return (
    <section className="prep-surface min-w-0 space-y-3 p-3.5 sm:p-5" aria-labelledby="coin-leaderboard-title">
      <h2 id="coin-leaderboard-title" className="flex items-center gap-2 text-lg font-bold"><Trophy size={18} aria-hidden="true" /> Coin leaderboard</h2>
      <p className="text-sm">Each question earns coins once per day. Hard earns 2 coins. Other levels earn 1.</p>
      <p className="flex items-center gap-2 text-sm font-semibold"><Gift size={16} aria-hidden="true" />
        {data && data.coins >= data.milestone ? 'Goodies milestone reached' : 'Earn 10,000 coins to unlock the goodies milestone'}
      </p>
      {data && <progress className="block w-full accent-amber-600" aria-label="Progress toward 10,000 coins"
        value={Math.min(data.coins, data.milestone)} max={data.milestone} />}
      {error ? <p className="text-sm" role="alert">{error} <button type="button" className="underline" onClick={onRefresh}>Retry</button></p> :
        !data ? <p className="text-sm" role="status">Loading leaderboard…</p> :
          !data.entries.length ? <p className="text-sm">The first coin earners will appear here.</p> :
            <ol className="divide-y divide-sand-300">
              {data.entries.map(entry => (
                <li key={entry.rank} className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-2 py-2 text-sm">
                  <span>#{entry.rank}</span><span className={entry.you ? 'font-bold' : undefined}>{entry.you ? 'You' : entry.name}</span>
                  <span className="inline-flex items-center gap-1"><Coins size={15} aria-hidden="true" /> {entry.coins.toLocaleString()}</span>
                </li>
              ))}
            </ol>}
      {data?.rank > data?.entries.length && <p className="text-sm">Your rank is #{data.rank}.</p>}
    </section>
  );
}
