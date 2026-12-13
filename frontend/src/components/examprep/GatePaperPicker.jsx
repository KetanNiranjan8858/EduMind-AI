import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clock, FileText } from 'lucide-react';
import { startGatePyqPaper } from '../../utils/api';

export function availableGatePapers(questions) {
  const groups = new Map();
  for (const { pyqPaper } of questions) {
    if (!pyqPaper) continue;
    const { year, set, number } = pyqPaper;
    const key = year + ':' + set;
    const paper = groups.get(key) || { year, set, numbers: [] };
    paper.numbers.push(number);
    groups.set(key, paper);
  }
  return [...groups.values()].filter(({ numbers }) => numbers.length === 65 &&
    numbers.sort((a, b) => a - b).every((number, index) => number === index + 1))
    .sort((a, b) => b.year - a.year || a.set.localeCompare(b.set));
}

export default function GatePaperPicker({ year, sets, selectedSet, yearFilter, bankStatus, onSetChange, onBack, onLaunch }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef();

  useEffect(() => {
    setBusy(false);
    setError('');
    return () => pending.current?.abort();
  }, [year, selectedSet]);

  async function start() {
    if (!selectedSet || busy) return;
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setError('');
    try {
      const { quiz } = await startGatePyqPaper(year, selectedSet, request.signal);
      if (!request.signal.aborted) onLaunch(quiz);
    } catch (err) {
      if (!request.signal.aborted) setError(err.message || 'Could not open this paper.');
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="prep-surface space-y-4 p-4 sm:p-5" aria-labelledby="gate-papers-heading">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="gate-papers-heading" className="flex items-center gap-2 text-lg font-bold">
          <FileText size={19} aria-hidden="true" /> Previous-year papers
        </h3>
        <button type="button" className="prep-secondary" onClick={onBack}>Back to mock tests</button>
      </header>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm font-semibold">Year{yearFilter}</label>
        {year && <label className="space-y-1 text-sm font-semibold">Paper set
          <select className="prep-pyq-filter" value={selectedSet || ''} onChange={event => onSetChange(event.target.value)}>
            <option value="" disabled>Choose CS1 or CS2</option>
            {sets.map(set => <option key={set} value={set}>{set}</option>)}
          </select>
        </label>}
      </div>
      {selectedSet ? <p className="flex flex-wrap items-center gap-2 text-sm">
        <strong>GATE {year} {selectedSet}</strong>
        <span>· 65 questions</span>
        <span className="inline-flex items-center gap-1">· <Clock size={15} aria-hidden="true" /> 180 minutes</span>
      </p> : <p className="text-sm">
        {bankStatus === 'loading' ? 'Loading papers…' : bankStatus === 'unavailable' ? 'The question bank is temporarily unavailable.'
          : year ? 'Choose a set to attempt the full paper.' : 'Choose a year to see the available paper sets.'}
      </p>}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      {selectedSet && <button type="button" className="prep-primary" onClick={start} disabled={busy}>
        {busy ? 'Opening paper…' : 'Start full paper'} <ArrowRight size={16} aria-hidden="true" />
      </button>}
    </section>
  );
}
