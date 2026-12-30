import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Bookmark, BookOpen, Check, ChevronDown, ChevronRight, Code, Cpu,
  Database, FileCode, Filter, GitBranch, HardDrive, Layers, List, Network, Play, Server, Sigma, Star, Wifi
} from 'lucide-react';
import { pickPracticeQuestions } from '../../utils/studyProgress';
import { getQuestionRules, getSafeOptions } from '../../utils/helpers';
import QuestionImage from '../QuestionImage';
import { groupBySubject, importantBanks, importantSearch, readBundle, selectBundles } from './importantQuestions';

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
      <button type="button" className="important-open" onClick={onView} aria-label={'Review ' + group.name + ' questions one by one'}>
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
        <span className="important-view">Review <ChevronRight size={16} aria-hidden="true" /></span>
      </button>
      <button type="button" className="prep-secondary" onClick={onAttempt}
        aria-label={'Attempt all ' + group.name + ' questions'}>
        <Play size={15} aria-hidden="true" /> Attempt
      </button>
    </li>
  );
}

function QuestionList({ questions, onOpen }) {
  return (
    <ol className="important-list divide-y divide-line overflow-hidden rounded-2xl bg-paper">
      {questions.map((question, index) => (
        <li key={question.id} className="min-w-0">
          <button type="button" className="prep-bank-question" onClick={() => onOpen(question)}>
            <span className="flex flex-wrap items-center gap-x-2 text-xs font-semibold">
              <span>Q{index + 1}</span>
              {question.important && <Star size={14} className="text-amber-ink" aria-label="Recommended" />}
              <span>{question.subjectName || question.subjectId}</span>
              {question.pyqYear && <span>PYQ {question.pyqYear}</span>}
            </span>
            <span className="line-clamp-3 min-w-0 break-words font-medium leading-relaxed text-ink">{question.question}</span>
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

function QuestionPreview({ group, index, onOpen, onAttempt }) {
  const question = group.questions[index];
  const count = group.questions.length;
  const { type } = getQuestionRules(question);
  const options = type === 'NAT' ? [] : getSafeOptions(question.options).filter(option => option.text);

  return (
    <article className="prep-surface important-preview" aria-labelledby="important-position">
      <progress value={index + 1} max={count} aria-label="Position in subject" />
      <div className="important-question">
        <div className="important-meta">
          <h3 id="important-position" aria-live="polite" aria-atomic="true">Question {index + 1} of {count}</h3>
          <span>{[question.difficulty, type, question.pyqYear && 'PYQ ' + question.pyqYear].filter(Boolean).join(' · ')}</span>
        </div>
        {question.topic && <p className="important-topic">{question.topic}</p>}
        <p className="important-stem">{question.question}</p>
        <QuestionImage key={question.id} url={question.imageUrl} />
        {type === 'NAT' && <p className="important-topic">Numerical answer</p>}
        {options.length > 0 && (
          <ul className="important-options" aria-label="Answer choices">
            {options.map(({ key, text }) => <li key={key}><strong>{key}</strong><span>{text}</span></li>)}
          </ul>
        )}
      </div>
      {count > 1 && <footer className="important-pager">
        <button type="button" className="prep-secondary" disabled={index === 0}
          onClick={() => onOpen(group.questions[index - 1])} aria-label="Previous question">
          <ArrowLeft size={16} aria-hidden="true" /> Previous
        </button>
        <button type="button" className="prep-primary" onClick={() => onAttempt([question], group.name)}>
          <Play size={15} aria-hidden="true" /> Attempt this question
        </button>
        <button type="button" className="prep-secondary" disabled={index === count - 1}
          onClick={() => onOpen(group.questions[index + 1])} aria-label="Next question">
          Next <ArrowRight size={16} aria-hidden="true" />
        </button>
      </footer>}
    </article>
  );
}

export default function QuestionBankPractice({ questions, review, subjects, examId, kind, bankStatus, query, onNavigate, onStartPractice, frequency, bookmarkStatus }) {
  const [filterOpen, setFilterOpen] = useState(false);
  const panel = useRef(null);
  const banks = useMemo(() => importantBanks(questions, review, examId), [questions, review, examId]);
  const groups = useMemo(() => groupBySubject(banks[kind], subjects), [banks, kind, subjects]);
  const selected = query.getAll('subject');
  const list = query.get('view') === 'list';
  const { visible, questions: pool } = selectBundles(groups, selected);
  const bundle = readBundle(visible, query);
  const ready = bankStatus === 'ready';
  const older = kind === 'saved' && bankStatus !== 'loading' && !selected.length ? banks.older : [];
  const scope = selected.length === 0 ? 'All subjects' : visible.length === 1 ? visible[0].name : 'Selected subjects';
  const title = kind === 'saved' ? 'My important questions' : 'Recommended important questions';

  function navigate(search, withinQuestion = false) {
    setFilterOpen(false);
    onNavigate(search);
    if (!withinQuestion) panel.current?.focus({ preventScroll: true });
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

  function openBundle(group, question = group.questions[0], showList = false) {
    const focus = { subjectId: group.id, questionId: question.id };
    navigate(importantSearch(kind, selected, showList, focus), Boolean(bundle && !list && !showList));
  }

  const backToSubjects = (
    <button type="button" className="important-back" onClick={() => navigate(importantSearch(kind, selected))}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to subjects
    </button>
  );

  if (query.has('bundle')) {
    const group = bundle?.group;
    return (
      <section className="important-bank important-reader" ref={panel} tabIndex={-1} aria-label="Important questions">
        <div className="important-toolbar">
          {backToSubjects}
          <span>{sources.find(source => source.kind === kind).name}</span>
        </div>
        {!ready || !group ? (
          <p role="status">{!ready ? (bankStatus === 'unavailable' ? 'Question bank unavailable.' : 'Loading questions…')
            : 'This subject has no matching important questions left.'}</p>
        ) : (
          <>
            <header className="important-summary">
              <h2>{group.name}</h2>
              <div className="important-actions">
                {group.questions.length > 1 && <button type="button" className="prep-secondary"
                  onClick={() => openBundle(group, group.questions[bundle.index], !list)}>
                  {list ? <BookOpen size={16} aria-hidden="true" /> : <List size={16} aria-hidden="true" />}
                  {list ? 'One by one' : 'View all'}
                </button>}
                <button type="button" className="prep-primary" onClick={() => start(group.questions, group.name)}>
                  <Play size={16} aria-hidden="true" />
                  {group.questions.length === 1 ? 'Attempt question' : 'Attempt subject (' + group.questions.length + ')'}
                </button>
              </div>
            </header>
            {bundle.removed && <p role="status">The previous question is no longer in this subject. Showing the first available question.</p>}
            {list && group.questions.length > 1
              ? <QuestionList questions={group.questions} onOpen={question => openBundle(group, question)} />
              : <QuestionPreview group={group} index={bundle.index} onOpen={question => openBundle(group, question)} onAttempt={start} />}
          </>
        )}
      </section>
    );
  }

  return (
    <section className="important-bank" ref={panel} tabIndex={-1} aria-label="Important questions">
      <div className="important-toolbar">
        <div className="important-sources" role="group" aria-label="Question source">
          {sources.map(({ kind: value, name, icon: Icon }) => (
            <button key={value} type="button" aria-pressed={kind === value}
              onClick={() => navigate(importantSearch(value))}>
              <Icon size={16} aria-hidden="true" /> {name}
              {ready && <span>{banks[value].length + (value === 'saved' ? banks.older.length : 0)}</span>}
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
      {list && backToSubjects}
      {kind === 'saved' && bookmarkStatus === 'offline' && (
        <p role="status" className="text-sm">Couldn’t sync with your account. Showing local marks. Reconnect or refresh to retry.</p>
      )}
      {!ready || !pool.length ? (
        <div className="prep-surface p-5 text-sm" role="status">
          {!ready ? (bankStatus === 'unavailable' ? 'The question bank is temporarily unavailable.' : 'Loading questions…')
            : selected.length ? <>No important questions remain in this selection. <button type="button" className="font-semibold underline"
              onClick={() => navigate(importantSearch(kind))}>Show all subjects</button></>
            : kind === 'saved' && bookmarkStatus === 'loading' ? 'Checking your saved questions…'
            : older.length ? 'Your older saved copies are available below.'
            : kind === 'saved' ? 'Mark questions as important during practice or a mock. For older marks, open this exam in the browser where you saved them to sync them.'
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
                onClick={() => start(pickPracticeQuestions(pool, 5, frequency))}>Practice 5</button>}
              <button type="button" className="prep-primary" onClick={() => start(pool)}>
                <Play size={16} aria-hidden="true" /> Attempt all ({pool.length})
              </button>
            </div>
          </header>
          {list ? <QuestionList questions={pool} onOpen={question => start([question])} /> : (
            <ul className="prep-surface important-subjects" aria-label="Subject bundles">
              {visible.map(group => <SubjectRow key={group.id} group={group}
                onView={() => openBundle(group)}
                onAttempt={() => start(group.questions, group.name)} />)}
            </ul>
          )}
        </>
      )}
      {older.length > 0 && (
        <section className="prep-surface space-y-3 p-4 text-sm">
          <h3 className="font-semibold">Older saved copies ({older.length})</h3>
          <p>These questions couldn’t be matched to the current bank. You can still read your saved copies here.</p>
          {older.map(({ key, question }) => (
            <details key={key}>
              <summary className="cursor-pointer break-words font-semibold">
                {question.subjectName || question.subjectId} · {question.question.slice(0, 85)}
              </summary>
              <p className="my-2 whitespace-pre-wrap break-words">{question.question}</p>
              <QuestionImage url={question.imageUrl} />
              {question.options && getQuestionRules(question).type !== 'NAT' && getSafeOptions(question.options).map(option => (
                <p key={option.key} className="break-words">{option.key}. {option.text}</p>
              ))}
            </details>
          ))}
        </section>
      )}
    </section>
  );
}
