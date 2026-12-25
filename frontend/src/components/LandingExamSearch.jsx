import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown, GraduationCap, Search, X } from 'lucide-react';
import { examDescription, searchExams } from '../utils/examSearch';

export default function LandingExamSearch({ exams, onChoose }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef(null);
  const form = useRef(null);
  const { results, match } = searchExams(exams, query);
  const highlighted = results[active];

  function close() {
    setOpen(false);
    setActive(-1);
  }

  useEffect(() => {
    if (!open) return;
    function outside(event) {
      if (!form.current?.contains(event.target)) close();
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useEffect(() => {
    if (open) form.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function choose(exam) {
    setQuery(exam.name);
    close();
    onChoose(exam);
  }

  function submit(event) {
    event.preventDefault();
    if (highlighted || match) choose(highlighted || match);
    else {
      input.current.focus();
      setOpen(true);
    }
  }

  function navigate(event) {
    if (event.key === 'Escape') {
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      if (!results.length) return;
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      setActive(active < 0 && direction < 0 ? results.length - 1 : (active + direction + results.length) % results.length);
    }
  }

  return (
    <form role="search" aria-label="Exam finder" className="landing-search" ref={form}
      onSubmit={submit} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}>
      <div className="landing-query">
        <Search size={21} aria-hidden="true" />
        <input ref={input} id="exam-search" role="combobox" aria-label="Search for your exam"
          aria-autocomplete="list" aria-expanded={open} aria-controls="landing-results"
          aria-activedescendant={open && highlighted ? 'result-' + highlighted.id : undefined}
          value={query} autoComplete="off" spellCheck={false} placeholder="Find your exam"
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={navigate}
          onChange={event => {
            setQuery(event.target.value);
            setActive(-1);
            setOpen(true);
          }} />
        {query ? <button type="button" aria-label="Clear search" className="landing-clear"
          onClick={() => { setQuery(''); setActive(-1); input.current.focus(); setOpen(true); }}>
          <X size={18} aria-hidden="true" />
        </button> : <ChevronDown className="landing-caret" size={17} aria-hidden="true" />}
      </div>
      <button type="submit" className="landing-primary">Start prep <ArrowRight size={18} aria-hidden="true" /></button>
      <div className="landing-dropdown" hidden={!open}>
        <ul role="listbox" aria-label="Matching exams" id="landing-results">
          {results.map((exam, index) => (
            <li key={exam.id} id={'result-' + exam.id} role="option" aria-selected={active === index}
              onMouseDown={event => event.preventDefault()} onClick={() => choose(exam)}>
              <GraduationCap size={21} aria-hidden="true" />
              <div><strong>{exam.name}</strong><small>{examDescription(exam)}</small></div>
              <ArrowUpRight size={17} aria-hidden="true" />
            </li>
          ))}
        </ul>
        {!results.length && <p role="status">No exams found. Try a different name.</p>}
      </div>
    </form>
  );
}
