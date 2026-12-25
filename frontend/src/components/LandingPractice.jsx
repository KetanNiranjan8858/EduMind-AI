import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ListChecks, X } from 'lucide-react';

// Shared aptitude examples. This preview never submits an attempt or alters a student's history.
const questions = [
  {
    prompt: 'A price rises by 20% and then falls by 20%. What is the net change?',
    options: ['No change', '4% fall', '4% rise', '8% fall'],
    answer: 1,
    reason: 'Start with ₹100. The price rises to ₹120, then falls by ₹24 to ₹96. That’s 4% below the starting price.'
  },
  {
    prompt: 'The average of five numbers is 18. Remove 30. What is the new average?',
    options: ['12', '14', '15', '16'],
    answer: 2,
    reason: 'The five numbers total 5 × 18 = 90. Subtract 30 and divide the remaining 60 by 4 to get 15.'
  },
  {
    prompt: 'A 120 m train passes a pole in 6 seconds. How fast is it travelling?',
    options: ['72 km/h', '60 km/h', '80 km/h', '20 km/h'],
    answer: 0,
    reason: 'The train travels its own length in 6 seconds. That’s 120 ÷ 6 = 20 m/s. Multiply by 3.6 to get 72 km/h.'
  }
];

export default function LandingPractice() {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(null);
  const prompt = useRef(null);
  const next = useRef(null);
  const started = useRef(false);
  const question = questions[index];
  const answered = selected !== null;
  const correct = selected === question.answer;

  useEffect(() => {
    if (answered) {
      started.current = true;
      next.current.scrollIntoView({ block: 'nearest' });
    } else if (started.current) {
      prompt.current.focus();
    }
  }, [answered]);

  function advance() {
    setSelected(null);
    setIndex((index + 1) % questions.length);
  }

  return (
    <div className="landing-sample" role="group" aria-labelledby="sample-prompt">
      <div className="landing-sample-head">
        <ListChecks size={21} aria-hidden="true" /> Quick practice
        <span>{index + 1} of {questions.length}</span>
      </div>
      <progress value={index + Number(answered)} max={questions.length} aria-label="Sample questions answered" />
      <p id="sample-prompt" ref={prompt} tabIndex={-1}>{question.prompt}</p>
      <div className="landing-choices">
        {question.options.map((option, i) => {
          const isAnswer = answered && i === question.answer;
          const missed = selected === i && !correct;
          const letter = 'ABCD'[i];
          return (
            <button type="button" key={letter} aria-disabled={answered} tabIndex={answered ? -1 : 0}
              className={isAnswer ? 'is-correct' : missed ? 'is-incorrect' : undefined}
              onClick={() => { if (!answered) setSelected(i); }}>
              <span aria-hidden="true">{isAnswer ? <Check size={16} /> : missed ? <X size={16} /> : letter}</span>
              {option}
            </button>
          );
        })}
      </div>
      <div role="status">
        {answered && <p><strong>{correct ? 'Correct!' : 'Correct answer – ' + question.options[question.answer] + '.'}</strong> {question.reason}</p>}
      </div>
      {answered && <button ref={next} type="button" className="landing-next" onClick={advance}>
        {index === questions.length - 1 ? 'Try again' : 'Next question'} <ArrowRight size={17} aria-hidden="true" />
      </button>}
    </div>
  );
}
