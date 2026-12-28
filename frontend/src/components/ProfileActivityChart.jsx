import { useTheme } from './ThemeToggle';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { last30DaysActivity } from '../utils/dailyActivity';

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'long', day: 'numeric' });
const countLabel = new Intl.NumberFormat(undefined, { notation: 'compact' });
const height = 240;
const margin = { left: 33, right: 34, top: 19, bottom: 31 };
const empty = [];
const series = [
  { key: 'attempted', label: 'Attempts', color: '--brand' },
  { key: 'wrong', label: 'Wrong answers', color: '--error', dash: [5, 3] },
  { key: 'accuracy', label: 'Accuracy', color: '--mint-ink', percent: true }
];

function valueFor(day, item) {
  const value = day[item.key];
  if (value === null) return item.percent && !day.attempted ? 'No attempts' : 'Unavailable';
  return item.percent ? Math.round(value) + '%' : value.toLocaleString();
}

export default function ProfileActivityChart({ attempts = empty, activity = empty, progress }) {
  const { theme } = useTheme();
  const canvas = useRef(null);
  const plot = useRef(null);
  const [now, setNow] = useState(() => new Date());
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState(null);
  const days = useMemo(() => last30DaysActivity(attempts, activity, progress, now), [attempts, activity, progress, now]);
  const innerWidth = Math.max(1, width - margin.left - margin.right);
  const xAt = index => margin.left + index * innerWidth / (days.length - 1);
  const activeDay = selected === null ? null : days[selected];

  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(plot.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const element = canvas.current;
    element.width = Math.round(width * scale);
    element.height = height * scale;
    const context = element.getContext('2d');
    if (!context) return;
    context.scale(scale, scale);
    const styles = getComputedStyle(element);
    const color = token => styles.getPropertyValue(token).trim();

    const highCount = Math.max(...days.map(day => day.attempted));
    const steps = Math.max(1, Math.ceil(highCount / 4));
    const bottom = height - margin.bottom;
    const chartHeight = bottom - margin.top;
    const yAt = (value, max) => bottom - value / max * chartHeight;

    context.font = '11px Inter, system-ui, sans-serif';
    context.textBaseline = 'middle';
    context.fillStyle = color('--body');
    for (let index = 0; index <= 4; index++) {
      const y = yAt(index, 4);
      context.strokeStyle = color('--line');
      context.beginPath();
      context.moveTo(margin.left, y);
      context.lineTo(width - margin.right, y);
      context.stroke();
      context.textAlign = 'right';
      context.fillText(countLabel.format(index * steps), margin.left - 5, y);
      context.textAlign = 'left';
      context.fillText(index * 25 + '%', width - margin.right + 4, y);
    }
    context.textAlign = 'center';
    [0, 7, 14, 21, 29].forEach(index => {
      context.fillText(shortDate.format(days[index].date), xAt(index), bottom + 17);
    });

    if (selected !== null) {
      const x = xAt(selected);
      context.strokeStyle = color('--muted');
      context.beginPath();
      context.moveTo(x, margin.top);
      context.lineTo(x, bottom);
      context.stroke();
    }

    for (const item of series) {
      const max = item.percent ? 100 : steps * 4;
      context.strokeStyle = color(item.color);
      context.fillStyle = color(item.color);
      context.lineWidth = 2;
      context.lineJoin = 'round';
      context.setLineDash(item.dash || []);
      context.beginPath();
      let continuous = false;
      days.forEach((day, index) => {
        const value = day[item.key];
        if (value == null) {
          continuous = false;
          return;
        }
        const x = xAt(index);
        const y = yAt(value, max);
        if (continuous) context.lineTo(x, y);
        else context.moveTo(x, y);
        continuous = true;
      });
      context.stroke();
      context.setLineDash([]);
      days.forEach((day, index) => {
        const value = day[item.key];
        if (value == null || (!day.attempted && selected !== index)) return;
        context.beginPath();
        context.arc(xAt(index), yAt(value, max), selected === index ? 4.5 : 2.5, 0, Math.PI * 2);
        context.fill();
      });
    }
  }, [days, selected, width, theme]);

  function chooseDay(event) {
    const left = plot.current.getBoundingClientRect().left;
    const fraction = (event.clientX - left - margin.left) / innerWidth;
    setSelected(Math.min(days.length - 1, Math.max(0, Math.round(fraction * (days.length - 1)))));
  }

  function moveDay(event) {
    const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!direction) return;
    event.preventDefault();
    setSelected(current => Math.min(days.length - 1, Math.max(0, (current ?? days.length - 1) + direction)));
  }

  return (
    <section aria-labelledby="profile-activity-title" className="min-w-0 space-y-3 ui-panel p-3.5 sm:p-5">
      <h2 id="profile-activity-title" className="text-lg font-bold">Question activity · Last 30 days</h2>
      <ul aria-label="Chart legend" className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold">
        {series.map(item => <li key={item.key} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-0.5 w-4" style={{ backgroundColor: 'var(' + item.color + ')' }} />{item.label}
        </li>)}
      </ul>
      <div ref={plot} tabIndex={0} role="group" aria-label="Daily question activity chart" aria-describedby="profile-chart-help"
        className="relative rounded-lg bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"
        style={{ height }} onKeyDown={moveDay}
        onFocus={() => setSelected(current => current ?? days.length - 1)} onBlur={() => setSelected(null)}
        onPointerMove={event => { if (event.pointerType === 'mouse') chooseDay(event); }}
        onPointerDown={chooseDay} onPointerLeave={event => { if (event.pointerType === 'mouse' && document.activeElement !== plot.current) setSelected(null); }}>
        <canvas ref={canvas} aria-hidden="true" className="block h-full w-full" />
        {activeDay && (
          <div className="pointer-events-none absolute top-2 z-10 w-40 rounded-lg border border-line bg-paper p-2 text-xs"
            style={{ left: Math.min(Math.max(4, xAt(selected) - 80), Math.max(4, width - 164)) }}>
            <p className="mb-1 font-bold">{longDate.format(activeDay.date)}</p>
            <dl className="space-y-0.5">
              {series.map(item => <div key={item.key} className="flex justify-between gap-1">
                <dt>{item.label}</dt><dd className="font-semibold" style={{ color: 'var(' + item.color + ')' }}>{valueFor(activeDay, item)}</dd>
              </div>)}
            </dl>
          </div>
        )}
      </div>
      <p id="profile-chart-help" className="text-xs text-body">Hover or tap a day for details. Use the arrow keys when the chart is focused.</p>
      <p role="status" className="sr-only">{activeDay ? [longDate.format(activeDay.date), ...series.map(item => item.label + ' ' + valueFor(activeDay, item))].join(', ') : ''}</p>
    </section>
  );
}
