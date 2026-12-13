import { useEffect, useId, useRef } from 'react';
import { Coins, Gift, Trophy, X } from 'lucide-react';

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

function CoinRank({ entry }) {
  return (
    <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 py-2.5 text-sm">
      <span className="tabular-nums">#{entry.rank}</span>
      <span className={entry.you ? 'break-words font-bold' : 'break-words'}>
        {entry.name}{entry.you && ' (you)'}
      </span>
      <span className="inline-flex items-center gap-1 tabular-nums">
        <Coins size={15} aria-hidden="true" /> {entry.coins.toLocaleString()}
      </span>
    </div>
  );
}

export default function PrepRewards({ examName, data, error, onRefresh, onClose }) {
  const titleId = useId();
  const viewer = data?.viewer;
  return (
    <section className={onClose ? 'space-y-3 p-4 sm:p-5' : 'prep-surface min-w-0 space-y-3 p-3.5 sm:p-5'} aria-labelledby={titleId}>
      <header className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="flex items-center gap-2 text-lg font-bold"><Trophy size={18} aria-hidden="true" /> Coin leaderboard</h2>
        {onClose && <button type="button" className="prep-secondary" aria-label="Close coin leaderboard" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>}
      </header>
      <p className="text-sm font-semibold">{examName}</p>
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
                <li key={entry.rank}>
                  <CoinRank entry={entry} />
                </li>
              ))}
            </ol>}
      {!error && viewer && viewer.rank > data.entries.length && (
        <div className="prep-leaderboard-viewer rounded-xl px-3 pt-2">
          <h3 className="text-xs font-semibold">Your position</h3>
          <CoinRank entry={viewer} />
        </div>
      )}
    </section>
  );
}

export function CoinLeaderboardSidebar({ examName, open, onClose, data, error, onRefresh }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog id="coin-leaderboard-drawer" ref={dialogRef} className="prep-leaderboard-drawer"
      aria-label="Coin leaderboard" onClose={onClose}
      onClick={event => {
        if (event.target === event.currentTarget && event.clientX < event.currentTarget.getBoundingClientRect().left) onClose();
      }}>
      <PrepRewards examName={examName} data={data} error={error} onRefresh={onRefresh} onClose={onClose} />
    </dialog>
  );
}
