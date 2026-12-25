import React, { useState } from 'react';
import { ChartNoAxesCombined, Check, ChevronDown, TrendingUp } from 'lucide-react';

// This illustrative data is separate from a student's results and activity.
const examples = {
  week: {
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    accuracy: [65, 82, 76, 90, 85, 93, 97], gain: 12, questions: 350, mocks: 4
  },
  month: {
    labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
    accuracy: [68, 81, 76, 87], gain: 8, questions: 1280, mocks: 12
  }
};

function AccuracyChart({ example }) {
  const [hover, setHover] = useState(null);
  const { accuracy, labels } = example;
  const last = accuracy.length - 1;
  const step = 360 / last;
  const y = value => (100 - value) * 3;
  const line = accuracy.reduce((path, value, i) => {
    if (!i) return 'M0 ' + y(value);
    const mid = (i - .5) * step;
    return path + ' C' + mid + ' ' + y(accuracy[i - 1]) + ' ' + mid + ' ' + y(value) + ' ' + i * step + ' ' + y(value);
  }, '');
  const point = hover ?? last;
  const style = { left: point * 100 / last + '%', top: y(accuracy[point]) / 1.2 + '%' };

  return (
    <div className="landing-chart" role="img" aria-label={'Sample accuracy. ' +
      labels.map((label, i) => label + ' ' + accuracy[i] + '%').join(', ')}>
      {[100, 90, 80, 70, 60].map(value => (
        <span key={value} className="landing-gridline" style={{ top: y(value) / 1.2 + '%' }}>
          <span>{value}%</span>
        </span>
      ))}
      <svg viewBox="0 0 360 120" preserveAspectRatio="none" aria-hidden="true"
        onPointerMove={event => {
          const rect = event.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(last, Math.round(last * (event.clientX - rect.left) / rect.width))));
        }} onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="accuracy-fill" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".24" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
          </linearGradient>
        </defs>
        <path d={line + ' V120 H0 Z'} fill="url(#accuracy-fill)" />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="3.4" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
      </svg>
      {labels.map((label, i) => <span className="landing-tick" key={label} style={{ left: i * 100 / last + '%' }}>{label}</span>)}
      <span className="landing-point" style={style}>{hover !== null && <b>{accuracy[point]}%</b>}</span>
    </div>
  );
}

export default function LandingPreview() {
  const [period, setPeriod] = useState('week');
  const example = examples[period];
  const mean = Math.round(example.accuracy.reduce((sum, x) => sum + x, 0) / example.accuracy.length);
  return (
    <figure className="landing-visual" aria-label="Example dashboard with sample data">
      <div className="landing-report">
        <div className="landing-report-head">
          <ChartNoAxesCombined size={23} aria-hidden="true" />
          <strong>Performance preview</strong>
          <label>
            <select aria-label="Sample chart period" value={period} onChange={event => setPeriod(event.target.value)}>
              <option value="week">This week</option>
              <option value="month">This month</option>
            </select>
            <ChevronDown size={14} aria-hidden="true" />
          </label>
        </div>
        <dl className="landing-stats" aria-live="polite">
          <div><dt>Accuracy</dt><dd>{mean}% <small><TrendingUp aria-hidden="true" size={13} />+{example.gain}%</small></dd></div>
          <div><dt>Questions</dt><dd>{example.questions.toLocaleString('en-IN')}</dd></div>
          <div><dt>Mock tests</dt><dd>{example.mocks}</dd></div>
        </dl>
        <AccuracyChart key={period} example={example} />
      </div>
      <div className="landing-streak landing-badge">
        <svg viewBox="0 0 30 36" width="24" height="28" fill="none" aria-hidden="true">
          <path fill="#f97316" d="M13 1C21 5 24 11 22 17c2-1 3-4 3-6 8 10 3 23-10 23S-3 20 6 11c0 4 1 5 2 6C7 9 15 8 13 1Z" />
          <path fill="#ffbd32" d="M15 34C5 33 7 22 12 18c0 3 1 4 2 4 0-4 4-6 3-10 8 10 7 21-2 22Z" />
          <path fill="#fff5c9" d="M15 34c-5-1-4-6 1-11 0 4 4 5 2 9l-3 2Z" />
        </svg>
        7-day streak
      </div>
      <div className="landing-goal landing-badge">
        <span><Check size={20} strokeWidth={3} aria-hidden="true" /></span>
        <div><strong>Daily goal met</strong><small>10 of 10 questions</small></div>
      </div>
    </figure>
  );
}

export function HeroLines() {
  return (
    <svg className="landing-lines" viewBox="0 0 900 560" preserveAspectRatio="none" fill="none" aria-hidden="true">
      {Array.from({ length: 25 }, (_, i) => (
        <path key={i} stroke="currentColor" strokeWidth=".9"
          d={'M0 ' + (420 + i * 6) + ' C210 ' + (620 - i * 5) + ' 325 ' + (100 + i * 17) +
            ' 548 ' + (235 + i * 7) + ' S800 ' + (340 - i * 7) + ' 920 ' + (102 - i * 4)} />
      ))}
    </svg>
  );
}
