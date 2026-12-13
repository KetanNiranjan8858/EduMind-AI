import { useState } from 'react';
import { createExamDashboard } from '../../utils/api';
import { useAdminPasswordConfirmation } from './AdminPasswordConfirmation';

const field = 'mt-1 block w-full rounded-lg border border-sand-300 bg-white px-3 py-2 text-sm';

export default function AdminCreateExamDashboard({ onCreate, onClose }) {
  const confirmAdminChange = useAdminPasswordConfirmation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const name = form.get('name').trim();
    const summary = form.get('summary').trim();
    const status = form.get('status');
    const subjects = form.get('subjects').split(/\r?\n/).map(subject => subject.trim()).filter(Boolean);
    if (!name || !summary || !subjects.length || subjects.length > 16 || subjects.some(subject => subject.length > 80)) {
      setError('Enter a name, an overview, and 1–16 subject names of up to 80 characters each.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await confirmAdminChange(
        'Create the ' + name + ' exam dashboard?',
        password => createExamDashboard({ name, summary, subjects, status }, password)
      );
      onCreate(result);
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form id="new-exam-dashboard" onSubmit={submit} className="m-3 space-y-3 rounded-xl border border-sand-300 bg-white p-4 text-teal-900 sm:m-5">
      <h2 className="text-lg font-bold">New exam dashboard</h2>
      <label className="block text-sm font-semibold">Exam name
        <input name="name" className={field} maxLength={50} required />
      </label>
      <label className="block text-sm font-semibold">Exam overview
        <textarea name="summary" className={field} rows={2} maxLength={600} required />
      </label>
      <label className="block text-sm font-semibold">Subjects (one per line)
        <textarea name="subjects" className={field} rows={4} maxLength={1296} required />
      </label>
      <label className="block text-sm font-semibold">Candidate visibility
        <select name="status" className={field}>
          <option value="visible">Show dashboard</option>
          <option value="coming-soon">Do not show (Coming soon)</option>
        </select>
      </label>
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="min-h-9 rounded-lg bg-teal-800 px-3 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? 'Creating…' : 'Create dashboard'}
        </button>
        <button type="button" onClick={onClose} disabled={busy} className="min-h-9 rounded-lg border border-sand-300 px-3 text-sm font-semibold">Cancel</button>
      </div>
    </form>
  );
}
