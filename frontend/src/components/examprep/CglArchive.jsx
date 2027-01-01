import React, { useState } from 'react';
import { ArrowUpRight, BookOpen, CalendarDays, ClipboardList, Play } from 'lucide-react';
import { cglShiftId } from '../../../../backend/src/utils/cglShift';
import { cglPapers, cglYears, filterPapers, tierOneCount, tierTwoCount } from '../../data/cgl/papers';
import { sheetKey } from '../../data/cgl/sheet';
import { readDraft } from '../../utils/examDrafts';
import CglSheet from './CglSheet';
import './CglArchive.css';

const batch = 15;

export default function CglArchive({ accountId, quizzes, starting, onStart }) {
  const [year, setYear] = useState('');
  const [limit, setLimit] = useState(batch);
  const [tier, setTier] = useState(1);
  const [date, setDate] = useState('');
  const [shift, setShift] = useState('');
  const [active, setActive] = useState(null);
  const years = cglYears.filter(y => filterPapers({ year: y, tier }).length);
  const days = new Map(filterPapers({ year, tier, shift }).map(p => [p.date, p.dateLabel]));
  const results = filterPapers({ year, tier, date, shift });
  const timed = new Map(quizzes.map(quiz => [cglShiftId(quiz.year, quiz.set), quiz]));
  const providers = [...new Set(results.map(p => p.provider))];
  const loadDrafts = () => new Set(cglPapers.filter(p => p.tier === 1 && readDraft(sheetKey(accountId, p.id))).map(p => p.id));
  const [drafts, setDrafts] = useState(loadDrafts);
  function chooseYear(value) {
    setYear(value);
    setDate('');
    setLimit(batch);
  }
  function chooseTier(value) {
    setLimit(batch);
    setTier(value);
    setDate('');
    setShift('');
    if (!filterPapers({ year, tier: value }).length) setYear('');
  }
  return <section aria-label="Public SSC CGL archive" className="cgl-archive prep-surface">
    <header className="cgl-head">
      <div className="cgl-tabs" role="group" aria-label="Exam tier">
        {[[1, 'Tier I', tierOneCount], [2, 'Tier II', tierTwoCount]].map(([id, label, count]) =>
          <button type="button" key={id} aria-pressed={tier === id} onClick={() => chooseTier(id)}>
            {label} <span>{count}</span>
          </button>)}
      </div>
      <a className="cgl-link" href="https://ssc.gov.in/home/answer-key" target="_blank" rel="noopener noreferrer">
        SSC answer key notices <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </header>
    <div className="cgl-filters">
      <label>Exam year
        <select className="ui-field" value={year} onChange={event => chooseYear(event.target.value)}>
          <option value="">All years</option>
          {years.map(y => <option key={y}>{y}</option>)}
        </select>
      </label>
      {tier === 1 && <label>Shift
        <select className="ui-field" value={shift} onChange={event => { setShift(event.target.value); setDate(''); setLimit(batch); }}>
          <option value="">All shifts</option>
          {[1, 2, 3].map(n => <option key={n} value={n}>Shift {n}</option>)}
        </select>
      </label>}
      <label className="cgl-day">Exam date
        <select className="ui-field" value={date} onChange={event => { setDate(event.target.value); setLimit(batch); }}>
          <option value="">All dates</option>
          {[...days].map(([day, label]) => <option key={day} value={day}>{label}</option>)}
        </select>
      </label>
      {tier === 1 && drafts.size > 0 && <label className="cgl-saved">Saved on this device
        <select className="ui-field" value="" onChange={event => setActive(cglPapers.find(p => p.id === event.target.value))}>
          <option value="" disabled>Resume a sheet ({drafts.size})</option>
          {cglPapers.filter(p => drafts.has(p.id)).map(p => <option key={p.id} value={p.id}>{p.dateLabel} · {p.label}</option>)}
        </select>
      </label>}
      {(year || date || shift) && <button className="cgl-link" type="button" onClick={() => { chooseYear(''); setShift(''); }}>Clear filters</button>}
    </div>
    <div className="cgl-meta">
      {tier === 1 && <p>Shifts with a published quiz can be attempted here. You can also use an answer sheet with your own PDF.</p>}
      <p role="status"><strong>{results.length} {results.length === 1 ? 'paper' : 'papers'}</strong> · {providers.join(' / ')}</p>
      {tier === 2 && <p>Filter by exam cycle. Each row shows the date the paper was held.</p>}
      {tier === 1 && results.some(paper => paper.year === 2026) &&
        <p>2026 keys are tentative. Open the PDF on the solutions page to see the diagrams.</p>}
    </div>
    <div className="cgl-list">
      {results.slice(0, limit).map(paper => {
        const title = paper.dateLabel + ', ' + paper.label;
        const quiz = timed.get(paper.id);
        return <article key={paper.id} className="cgl-row">
          <div className="cgl-date"><CalendarDays size={17} aria-hidden="true" />
            <h3>{paper.dateLabel}</h3><span>{paper.label}</span>
            {tier === 2 && <small>{paper.year} cycle</small>}</div>
          <div className="cgl-actions">
            {quiz && <button type="button" className="prep-primary" disabled={Boolean(starting)}
              onClick={() => onStart(quiz)} aria-label={'Start quiz for ' + title}>
              <Play size={15} aria-hidden="true" />
              {starting === quiz ? 'Opening…' : quiz.adapted ? 'Start adapted quiz' : 'Start quiz'}
            </button>}
            {tier === 1 && <button type="button" className="prep-secondary" onClick={() => setActive(paper)}
              aria-label={'Answer sheet for ' + title}>
              <ClipboardList size={15} aria-hidden="true" />{drafts.has(paper.id) ? 'Resume sheet' : 'Answer sheet'}
            </button>}
            <a className="cgl-open" href={paper.url} target="_blank" rel="noopener noreferrer"
              aria-label={'Open ' + title + ' on ' + paper.provider + ' in a new tab'}>
              <BookOpen size={15} aria-hidden="true" />Open reference<ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        </article>;
      })}
    </div>
    {limit < results.length && <button type="button" className="prep-secondary w-full mt-3"
      onClick={() => setLimit(limit + batch)}>Show more papers ({results.length - limit} remaining)</button>}
    {active && <CglSheet key={active.id} accountId={accountId} paper={active} onClose={() => { setActive(null); setDrafts(loadDrafts()); }} />}
  </section>;
}
