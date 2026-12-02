import { useEffect, useRef, useState } from 'react';

const emptyTasks = [];

function readTasks(key) {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    return Array.isArray(stored) ? stored : emptyTasks;
  } catch {
    return emptyTasks;
  }
}

export default function useStudyTasks(accountKey, ready) {
  const storageKey = 'edumind_study_tasks_' + accountKey;
  const [snapshot, setSnapshot] = useState({ key: null, tasks: emptyTasks });
  const [now, setNow] = useState(Date.now);
  const currentSnapshot = useRef(snapshot);
  const loaded = ready && snapshot.key === storageKey;
  const tasks = loaded ? snapshot.tasks : emptyTasks;

  useEffect(() => {
    if (!ready) return;

    function load() {
      const next = { key: storageKey, tasks: readTasks(storageKey) };
      currentSnapshot.current = next;
      setSnapshot(next);
    }
    function sync(event) {
      if (event.key === storageKey || event.key === null) load();
    }

    load();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [ready, storageKey]);

  useEffect(() => {
    if (!loaded) return;
    let timeout;

    function checkTime() {
      const time = Date.now();
      setNow(time);
      window.clearTimeout(timeout);

      let nextDeadline = Infinity;
      for (const task of tasks) {
        if (!task.completed && task.deadline > time) nextDeadline = Math.min(nextDeadline, task.deadline);
      }
      if (Number.isFinite(nextDeadline)) timeout = window.setTimeout(checkTime, Math.min(nextDeadline - time, 2_147_000_000));
    }

    checkTime();
    window.addEventListener('focus', checkTime);
    document.addEventListener('visibilitychange', checkTime);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('focus', checkTime);
      document.removeEventListener('visibilitychange', checkTime);
    };
  }, [loaded, tasks]);

  function changeTasks(change) {
    if (currentSnapshot.current.key !== storageKey || !ready) return;
    const next = { key: storageKey, tasks: change(currentSnapshot.current.tasks) };
    currentSnapshot.current = next;
    setSnapshot(next);
    setNow(Date.now());
    try { localStorage.setItem(storageKey, JSON.stringify(next.tasks)); } catch {}
  }

  function saveTask(id, title, duration) {
    const deadline = duration == null ? null : Date.now() + duration * 60_000;
    if (!id) {
      const nextId = globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
      changeTasks(items => [...items, { id: nextId, title, deadline, completed: false, alertDismissed: false }]);
      return;
    }

    changeTasks(items => items.map(task => task.id === id ? {
      ...task,
      title,
      deadline: duration === undefined ? task.deadline : deadline,
      alertDismissed: duration === undefined ? task.alertDismissed : false
    } : task));
  }

  return {
    tasks,
    alerts: tasks.filter(task => !task.completed && task.deadline != null && task.deadline <= now && !task.alertDismissed),
    saveTask,
    removeTask: id => changeTasks(items => items.filter(task => task.id !== id)),
    toggleTask: id => changeTasks(items => items.map(task => task.id === id
      ? { ...task, completed: !task.completed, alertDismissed: false }
      : task)),
    dismissAlert: id => changeTasks(items => items.map(task => task.id === id ? { ...task, alertDismissed: true } : task))
  };
}
