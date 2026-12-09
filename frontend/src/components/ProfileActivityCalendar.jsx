import React, { useMemo, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { yearlyQuestionActivity } from '../utils/dailyActivity';
import './ProfileActivityCalendar.css';

const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'short' });
const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
const counts = new Intl.NumberFormat();
const arrowOffsets = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
const empty = [];

function intensity(attempted) {
  if (attempted === 0) return 0;
  if (attempted < 5) return 1;
  if (attempted < 10) return 2;
  return attempted < 20 ? 3 : 4;
}

export default function ProfileActivityCalendar({ attempts = empty, activity = empty, progress, now }) {
  const [selectedYear, setSelectedYear] = useState(null);
  const [selectedDay, setSelectedDay] = useState(null);
  const [hoveredDay, setHoveredDay] = useState(null);
  const dayRefs = useRef([]);
  const history = useMemo(() => yearlyQuestionActivity(attempts, activity, progress, new Date(now)),
    [attempts, activity, progress, now]);
  const year = history.years.includes(selectedYear) ? selectedYear : history.years[0];
  const days = useMemo(() => history.daysForYear(year), [history, year]);
  const lastAvailable = days.findLastIndex(day => !day.future);
  const initialDay = days.findLastIndex(day => day.attempted > 0);
  const focusedIndex = selectedDay ?? (initialDay >= 0 ? initialDay : lastAvailable);
  const activeDay = days[hoveredDay ?? focusedIndex];
  const offset = days[0].date.getDay();
  const weeks = Math.ceil((days.length + offset) / 7);
  const activeDays = days.filter(day => day.attempted > 0).length;
  const total = days.reduce((sum, day) => sum + day.attempted, 0);
  let longest = 0;
  let consecutive = 0;
  for (const day of days) {
    consecutive = day.attempted > 0 ? consecutive + 1 : 0;
    longest = Math.max(consecutive, longest);
  }

  function changeYear(event) {
    setSelectedYear(Number(event.target.value));
    setSelectedDay(null);
    setHoveredDay(null);
  }

  function moveFocus(event, index) {
    let next = index;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = lastAvailable;
    else if (Object.hasOwn(arrowOffsets, event.key)) next += arrowOffsets[event.key];
    else return;
    event.preventDefault();
    dayRefs.current[Math.max(0, Math.min(lastAvailable, next))]?.focus();
  }

  return (
    <section className="prep-surface profile-calendar" aria-labelledby="profile-calendar-title">
      <header className="profile-calendar-header">
        <div>
          <h2 id="profile-calendar-title"><CalendarDays size={19} aria-hidden="true" /> Study activity</h2>
          <p>{counts.format(total)} questions attempted on {counts.format(activeDays)} {activeDays === 1 ? 'day' : 'days'} in {year}</p>
        </div>
        <label className="profile-calendar-year">Year
          <select value={year} onChange={changeYear}>
            {history.years.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
      </header>

      <div className="profile-calendar-scroll">
        <div className="profile-calendar-board" style={{ '--weeks': weeks }}>
          <div className="profile-calendar-months" aria-hidden="true">
            {days.map(({ date }, index) => date.getDate() === 1 && (
              <span key={date.getMonth()} style={{ gridColumn: Math.floor((index + offset) / 7) + 1 }}>{monthLabel.format(date)}</span>
            ))}
          </div>
          <div className="profile-calendar-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
          <div className="profile-calendar-days" role="group" aria-label={'Daily practice activity in ' + year} onMouseLeave={() => setHoveredDay(null)}>
            {days.map((day, index) => {
              const key = day.date.toDateString();
              const cell = index + offset;
              const position = { gridRow: cell % 7 + 1, gridColumn: Math.floor(cell / 7) + 1 };
              if (day.future) return <span key={key} className="profile-calendar-day profile-calendar-future" style={position} aria-hidden="true" />;
              const label = dateLabel.format(day.date) + ', ' + counts.format(day.attempted) + ' attempted';
              return (
                <button key={key} ref={element => { dayRefs.current[index] = element; }} type="button"
                  className="profile-calendar-day" data-level={intensity(day.attempted)} style={position}
                  tabIndex={index === focusedIndex ? 0 : -1} aria-label={label} title={label}
                  onMouseEnter={() => setHoveredDay(index)} onFocus={() => { setSelectedDay(index); setHoveredDay(null); }}
                  onClick={() => setSelectedDay(index)} onKeyDown={event => moveFocus(event, index)} />
              );
            })}
          </div>
        </div>
      </div>

      <div className="profile-calendar-footer">
        {activeDay && <p><strong>{dateLabel.format(activeDay.date)}</strong> · {counts.format(activeDay.attempted)} attempted
          {activeDay.attempted > 0 && activeDay.accuracy !== null && ` · ${Math.round(activeDay.accuracy)}% accuracy · ${counts.format(activeDay.wrong)} wrong`}</p>}
        <div className="profile-calendar-legend" aria-label="Green shades show higher attempt counts">
          Less{[0, 1, 2, 3, 4].map(level => <span key={level} className="profile-calendar-day" data-level={level} aria-hidden="true" />)}More
        </div>
      </div>
      <p className="profile-calendar-streaks">Current streak <strong>{history.streak} {history.streak === 1 ? 'day' : 'days'}</strong><span>Longest in {year} <strong>{longest} {longest === 1 ? 'day' : 'days'}</strong></span></p>
    </section>
  );
}
