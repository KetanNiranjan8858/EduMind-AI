import React, { useEffect, useRef, useState } from 'react';
import { ListTodo, Pencil, Plus, Trash2 } from 'lucide-react';
import { formatTime } from '../../utils/helpers';

const inputClass = 'ui-field block min-h-10 w-full rounded-lg border border-line bg-paper px-2.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand';
const secondary = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-paper px-2.5 text-xs font-semibold text-ink hover:bg-canvas';
const primary = 'min-h-9 rounded-lg bg-button px-3 text-xs font-semibold text-white hover:bg-hover';
const iconButton = 'grid h-9 w-9 shrink-0 place-items-center rounded-lg text-brand hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand';

export default function StudyTaskList({ tasks, saveTask, toggleTask, removeTask }) {
  const [form, setForm] = useState(null);
  const [now, setNow] = useState(Date.now);
  const editField = useRef(null);
  const activeCount = tasks.filter(task => !task.completed).length;
  const timerRunning = tasks.some(task => !task.completed && task.deadline > now);

  useEffect(() => { setNow(Date.now()); }, [tasks]);
  useEffect(() => {
    if (!timerRunning) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [timerRunning]);

  useEffect(() => {
    if (form) editField.current?.focus();
  }, [form?.id, Boolean(form)]);

  function handleSave(event) {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) {
      editField.current.setCustomValidity('Enter a task name.');
      editField.current.reportValidity();
      return;
    }
    const minutes = Number(form.minutes);
    let duration;
    if (form.timer === 'new' && form.minutes !== '') {
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return;
      duration = minutes;
    } else if (form.timer === 'remove') {
      duration = null;
    }
    saveTask(form.id, title, duration);
    setForm(null);
  }

  return (
    <section aria-labelledby="study-task-heading" className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 id="study-task-heading" className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <ListTodo className="h-4 w-4 shrink-0" /> To-do list
          </h3>
          {tasks.length > 0 && <span className="text-xs text-body">{activeCount} open · {tasks.length - activeCount} done</span>}
        </div>
        {!form && <button type="button" className={secondary} onClick={() => setForm({ id: null, title: '', timer: 'new', minutes: '' })}>
          <Plus className="h-3.5 w-3.5" /> Add task
        </button>}
      </div>
      {form && (
        <form onSubmit={handleSave} aria-label={form.id ? 'Edit task' : 'New task'} className="flex flex-wrap items-end gap-3 rounded-xl bg-canvas p-3">
          <label className="w-full space-y-1 text-xs font-semibold text-ink sm:w-auto sm:min-w-44 sm:flex-1">
            <span>Task name</span>
            <input ref={editField} className={inputClass} value={form.title} required maxLength={120} placeholder="e.g. Review scheduling notes"
              onChange={event => { event.target.setCustomValidity(''); setForm({ ...form, title: event.target.value }); }} />
          </label>
          {form.id && (
            <label className="min-w-36 space-y-1 text-xs font-semibold text-ink">
              <span>Timer</span>
              <select className={inputClass} value={form.timer} onChange={event => setForm({ ...form, timer: event.target.value })}>
                <option value="keep">Keep current</option>
                <option value="new">Set new timer</option>
                <option value="remove">Remove timer</option>
              </select>
            </label>
          )}
          {form.timer === 'new' && (
            <label className="min-w-28 space-y-1 text-xs font-semibold text-ink">
              <span>Time limit (minutes)</span>
              <input type="number" className={inputClass + ' max-w-36'} min="1" max="1440" step="1"
                required={Boolean(form.id)} value={form.minutes} placeholder={form.id ? 'e.g. 25' : 'Optional'}
                onChange={event => setForm({ ...form, minutes: event.target.value })} />
            </label>
          )}
          <div className="flex min-h-10 items-center gap-1.5">
            <button type="submit" className={primary}>{form.id ? 'Save changes' : 'Save task'}</button>
            <button type="button" className={secondary} onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}
      {!tasks.length && !form && <p className="text-sm text-body">Add a study task and set a timer if you want a reminder.</p>}
      {tasks.length > 0 && (
        <ul className="max-h-64 divide-y divide-line overflow-y-auto pr-1">
          {tasks.map(task => {
            const seconds = task.deadline == null ? null : Math.max(0, Math.ceil((task.deadline - now) / 1000));
            const timeLeft = seconds == null ? '' : seconds >= 3600
              ? Math.floor(seconds / 3600) + 'h ' + formatTime(seconds % 3600)
              : formatTime(seconds);
            const titleId = 'study-task-title-' + task.id;
            return (
              <li key={task.id} className="flex flex-wrap items-center gap-1 py-1.5">
                <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5">
                  <input type="checkbox" aria-labelledby={titleId} checked={task.completed} onChange={() => toggleTask(task.id)} className="h-4 w-4 shrink-0 accent-brand" />
                  <span className="min-w-0 flex-1">
                    <span id={titleId} className={'block break-words text-sm font-medium ' + (task.completed ? 'text-body line-through' : 'text-ink')}>{task.title}</span>
                    {task.completed ? <span className="text-xs text-brand">Completed</span>
                      : seconds === 0 ? <span className="text-xs font-semibold text-amber-ink">Time’s up</span>
                        : seconds !== null && <span className="font-mono text-xs tabular-nums text-brand">{timeLeft} left</span>}
                  </span>
                </label>
                <button type="button" className={iconButton} aria-label={'Edit ' + task.title}
                  onClick={() => setForm({ id: task.id, title: task.title, timer: 'keep', minutes: '' })}><Pencil className="h-4 w-4" /></button>
                <button type="button" className={iconButton + ' hover:text-error'} aria-label={'Delete ' + task.title}
                  onClick={() => { removeTask(task.id); if (form?.id === task.id) setForm(null); }}><Trash2 className="h-4 w-4" /></button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
