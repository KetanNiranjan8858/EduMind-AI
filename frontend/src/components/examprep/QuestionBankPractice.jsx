import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Bookmark, BookOpen, Check, ChevronDown, ChevronRight, Code, Cpu,
  Database, FileCode, Filter, GitBranch, HardDrive, Layers, Network, Play, Server, Sigma, Star, Wifi
} from 'lucide-react';
import { pickPracticeQuestions } from '../../utils/studyProgress';
import { groupBySubject, importantBanks, importantSearch, selectBundles } from './importantQuestions';

const icons = { sigma: Sigma, cpu: Cpu, server: Server, code: Code, 'git-branch': GitBranch,
  network: Network, 'file-code': FileCode, 'hard-drive': HardDrive, database: Database, wifi: Wifi };
const sources = [
  { kind: 'saved', name: 'Saved by me', icon: Bookmark },
  { kind: 'important', name: 'Recommended', icon: Star }
];
const questionCount = count => count + (count === 1 ? ' question' : ' questions');

function SubjectRow({ group, onView, onAttempt }) {
  const Icon = icons[group.icon] || BookOpen;
  return (
    <li className="important-subject">
      <button type="button" className="important-open" onClick={onView} aria-label={'View ' + group.name + ' questions'}>
        <span className="important-icon"><Icon size={21} aria-hidden="true" /></span>
        <span className="min-w-0">
          <strong>{group.name}</strong>
          <span className="important-count">{questionCount(group.questions.length)}</span>
        </span>
        <span className="important-levels">
          {['Easy', 'Medium', 'Hard'].map(level => group.levels[level] > 0 && (
            <span key={level} data-level={level}>{group.levels[level]} {level}</span>
          ))}
        </span>
        <span className="important-view">View <ChevronRight size={16} aria-hidden="true" /></span>
      </button>
      <button type="button" className="prep-secondary" onClick={onAttempt}
        aria-label={'Attempt all ' + group.name + ' questions'}>
        <Play size={15} aria-hidden="true" /> Attempt
      </button>
    </li>
  );
}

function QuestionList({ questions, onStart }) {
  return (
    <ol className="important-list grid gap-2.5 md:grid-cols-2">
      {questions.map((question, index) => (
        <li key={question.id} className="min-w-0">
          <button type="button" className="prep-bank-question" onClick={() => onStart([question])}>
            <span className="flex flex-wrap items-center gap-x-2 text-xs font-semibold">
              <span>Q{index + 1}</span>
              {question.important && <Star size={14} className="text-amber-600" aria-label="Recommended" />}
              <span>{question.subjectName || question.subjectId}</span>
              {question.pyqYear && <span>PYQ {question.pyqYear}</span>}
            </span>
            <span className="line-clamp-3 min-w-0 break-words text-sm">{question.question}</span>
            <span className="flex flex-wrap items-center gap-2 text-xs">
              {question.difficulty} · {question.questionType}
              <ArrowRight className="ml-auto" size={15} aria-hidden="true" />
            </span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export default function QuestionBankPractice({ questions, review, subjects, examId, kind, bankStatus, query, onNavigate, onStartPractice }) {
  const [filterOpen, setFilterOpen] = useState(false);
  const panel = useRef(null);
  const banks = useMemo(() => importantBanks(questions, review, examId), [questions, review, examId]);
  const groups = useMemo(() => groupBySubject(banks[kind], subjects), [banks, kind, subjects]);
  const selected = query.getAll('subject');
  const list = query.get('view') === 'list';
  const { visible, questions: pool } = selectBundles(groups, selected);
  const ready = bankStatus === 'ready';
  const scope = selected.length === 0 ? 'All subjects' : visible.length === 1 ? visible[0].name : 'Selected subjects';
  const title = kind === 'saved' ? 'My important questions' : 'Recommended important questions';

  function navigate(search) {
    setFilterOpen(false);
    onNavigate(search);
    panel.current?.focus({ preventScroll: true });
    // A long subject list and a long question list share the dashboard's scroll container.
    panel.current?.closest('main')?.scrollTo({ top: 0 });
  }

  function toggleSubject(id) {
    const ids = selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id];
    onNavigate(importantSearch(kind, ids, list));
  }

  function start(items, name = scope) {
    if (items.length) onStartPractice(items, title + ' · ' + name);
  }

  return (
    <section className="important-bank" ref={panel} tabIndex={-1} aria-label="Important questions">
      <div className="important-toolbar">
        <div className="important-sources" role="group" aria-label="Question source">
          {sources.map(({ kind: value, name, icon: Icon }) => (
            <button key={value} type="button" aria-pressed={kind === value}
              onClick={() => navigate(importantSearch(value))}>
              <Icon size={16} aria-hidden="true" /> {name}
              {ready && <span>{banks[value].length}</span>}
            </button>
          ))}
        </div>
        {ready && groups.length > 0 && (
          <button type="button" className="prep-secondary" aria-controls="important-filter" aria-expanded={filterOpen}
            onClick={() => setFilterOpen(open => !open)}>
            <Filter size={16} aria-hidden="true" /> Filter by subject{selected.length > 0 && ' (' + selected.length + ')'}
            <ChevronDown size={15} aria-hidden="true" className={filterOpen ? 'rotate-180' : ''} />
          </button>
        )}
      </div>
      {ready && groups.length > 0 && (
        <div id="important-filter" role="group" aria-label="Filter by subject" hidden={!filterOpen}>
          <button type="button" aria-pressed={!selected.length} onClick={() => onNavigate(importantSearch(kind, [], list))}>
            All subjects
          </button>
          {groups.map(group => (
            <button key={group.id} type="button" aria-pressed={selected.includes(group.id)} onClick={() => toggleSubject(group.id)}>
              {selected.includes(group.id) && <Check size={15} aria-hidden="true" />}
              {group.name} ({group.questions.length})
            </button>
          ))}
        </div>
      )}
      {list && <button type="button" className="important-back"
        onClick={() => navigate(importantSearch(kind, selected.length > 1 ? selected : []))}>
        <ArrowLeft size={16} aria-hidden="true" /> Back to subjects
      </button>}
      {!ready || !pool.length ? (
        <div className="prep-surface p-5 text-sm" role="status">
          {!ready ? (bankStatus === 'unavailable' ? 'The question bank is temporarily unavailable.' : 'Loading questions…')
            : selected.length ? <>No important questions remain in this selection. <button type="button" className="font-semibold underline"
              onClick={() => navigate(importantSearch(kind))}>Show all subjects</button></>
            : kind === 'saved' ? 'Choose “Mark as important” during practice or a mock to save questions here.'
              : 'No questions have been recommended for this exam yet.'}
        </div>
      ) : (
        <>
          <header className="important-summary">
            <div className="flex min-w-0 items-center gap-3">
              <span className="important-icon"><Layers size={23} aria-hidden="true" /></span>
              <div className="min-w-0">
                <h3>{scope}</h3>
                <p aria-live="polite">{questionCount(pool.length)}{visible.length > 1 && ' across ' + visible.length + ' subjects'}</p>
              </div>
            </div>
            <div className="important-actions">
              {!list && <button type="button" className="prep-secondary" onClick={() => navigate(importantSearch(kind, selected, true))}>
                View all <ArrowRight size={16} aria-hidden="true" />
              </button>}
              {list && pool.length > 5 && <button type="button" className="prep-secondary"
                onClick={() => start(pickPracticeQuestions(pool, 5))}>Practice 5</button>}
              <button type="button" className="prep-primary" onClick={() => start(pool)}>
                <Play size={16} aria-hidden="true" /> Attempt all ({pool.length})
              </button>
            </div>
          </header>
          {list ? <QuestionList questions={pool} onStart={start} /> : (
            <ul className="prep-surface important-subjects" aria-label="Subject bundles">
              {visible.map(group => <SubjectRow key={group.id} group={group}
                onView={() => navigate(importantSearch(kind, [group.id], true))}
                onAttempt={() => start(group.questions, group.name)} />)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
