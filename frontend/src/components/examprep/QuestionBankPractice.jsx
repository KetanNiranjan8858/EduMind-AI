import { useState } from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { pickPracticeQuestions } from '../../utils/studyProgress';

const pageSize = 8;

export default function QuestionBankPractice({ questions, kind, year, bankStatus, onStartPractice }) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(questions.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const title = kind === 'saved' ? 'My important questions' : kind === 'important' ? 'Recommended important questions'
    : year ? year + ' PYQs' : 'Previous-year questions';

  function start(items) {
    onStartPractice(items, title);
  }

  return (
    <section className="prep-surface min-w-0 space-y-3 p-3.5 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold">{title}</h3>
          {bankStatus === 'ready' && <p className="text-xs">{questions.length} questions match your filters</p>}
        </div>
        {questions.length > 0 && <button type="button" className="prep-primary"
          onClick={() => start(pickPracticeQuestions(questions, Math.min(5, questions.length)))}>
          Practice {Math.min(5, questions.length)} {questions.length === 1 ? 'question' : 'questions'}
        </button>}
      </header>
      {!questions.length && <p role="status" className="text-sm">
        {bankStatus === 'loading' ? 'Loading questions…' : bankStatus === 'unavailable' ? 'The question bank is temporarily unavailable.'
          : kind === 'saved' ? 'Use Mark as important on a question during a practice session or mock to save it here.' : 'No questions match these filters.'}
      </p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {questions.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(question => (
          <li key={question.id}>
            <button type="button" className="prep-bank-question" onClick={() => start([question])}>
              <span className="block text-xs font-semibold">
                {question.important && <Star size={14} className="mr-1 inline text-amber-600" aria-label="Important" />}
                {question.subjectName || question.subjectId}
                {question.pyqYear && ' · PYQ ' + question.pyqYear}
              </span>
              <span className="line-clamp-2 min-w-0 break-words text-sm">{question.question}</span>
              <span className="flex items-center justify-between gap-2 text-xs">{question.difficulty} <ArrowRight size={15} aria-hidden="true" /></span>
            </button>
          </li>
        ))}
      </ul>
      {pageCount > 1 && <nav aria-label="Question pages" className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" className="prep-secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <span>Page {currentPage} of {pageCount}</span>
        <button type="button" className="prep-secondary" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
      </nav>}
    </section>
  );
}
