import React, { useEffect, useState } from 'react';
import { fetchExamDashboard, saveExamDashboard, saveExamDashboardStatus } from '../../utils/api';
import { examDashboardStatus } from '../../data/examTracks';
import { useAdminPasswordConfirmation } from './AdminPasswordConfirmation';

const field = 'mt-1 block min-h-10 w-full rounded-lg border border-sand-300 bg-white px-3 py-2 text-sm';

export default function AdminExamDashboard({ exam, onPreview, onStatusChange, onManage }) {
  const confirmAdminChange = useAdminPasswordConfirmation();
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const status = examDashboardStatus(exam.id);

  useEffect(() => {
    let active = true;
    setError('');
    fetchExamDashboard(exam.id).then(result => {
      if (active) setForm(result.dashboard);
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [exam.id, revision]);

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { dashboard } = await confirmAdminChange('Save changes to the ' + exam.name + ' dashboard?', password => saveExamDashboard(exam.id, form, password));
      setForm(dashboard);
      setNotice(exam.name + ' dashboard updated.');
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally { setBusy(false); }
  }

  async function changeStatus(nextStatus) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    const prompt = nextStatus === 'deleted'
      ? 'Delete ' + exam.name + ' from the candidate dashboard list? You can restore it here.'
      : nextStatus === 'coming-soon' ? 'Show Coming soon for ' + exam.name + '?'
        : 'Show ' + exam.name + ' to candidates?';
    try {
      const result = await confirmAdminChange(prompt, password => saveExamDashboardStatus(exam.id, nextStatus, password));
      onStatusChange(exam.id, result.status);
      setNotice('Dashboard visibility updated.');
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally { setBusy(false); }
  }

  return (
    <section className="space-y-3 p-3 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sand-300 bg-white p-3">
        <h2 className="text-lg font-bold">{exam.name} dashboard</h2>
        <button type="button" onClick={onPreview} className="min-h-9 rounded-lg border border-sand-300 px-3 text-xs font-semibold text-teal-800">Preview dashboard</button>
      </header>
      <nav aria-label={exam.name + ' content'} className="flex flex-wrap gap-2">
        {[['questions', 'Edit questions and topics'], ['pyqs', 'Manage PYQs'], ['mocktests', 'Mocks and weekly challenges'], ['library', 'Notes and PYQ books']].map(([id, label]) =>
          <button type="button" key={id} className="prep-secondary" onClick={() => onManage(id)}>{label}</button>
        )}
      </nav>
      {error && <p role="alert" className="text-sm text-rose-800">{error} {!form && <button type="button" className="font-semibold underline" onClick={() => setRevision(value => value + 1)}>Retry</button>}</p>}
      {notice && <p role="status" className="rounded-lg bg-teal-50 p-2 text-sm text-teal-900">{notice}</p>}
      <section aria-label="Dashboard visibility" className="space-y-2 rounded-xl border border-sand-300 bg-white p-4">
        <h3 className="font-bold">Candidate visibility</h3>
        <p className="text-sm">{status === 'coming-soon' ? 'Candidates see Coming soon.' : status === 'deleted'
          ? 'Deleted from candidate choices. Admin can restore it.' : 'Candidates can open this dashboard.'}</p>
        <div className="flex flex-wrap gap-2">
          {status !== 'visible' && <button type="button" disabled={busy} className="prep-secondary" onClick={() => changeStatus('visible')}>{status === 'deleted' ? 'Restore dashboard' : 'Show dashboard'}</button>}
          {status === 'visible' && <button type="button" disabled={busy} className="prep-secondary" onClick={() => changeStatus('coming-soon')}>Do not show</button>}
          {status !== 'deleted' && <button type="button" disabled={busy} className="rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800" onClick={() => changeStatus('deleted')}>Delete dashboard</button>}
        </div>
      </section>
      {form ? (
        <form onSubmit={save} className="space-y-3 rounded-xl border border-sand-300 bg-white p-4">
          <h3 className="font-bold">Student overview</h3>
          <p className="text-sm">The heading and overview appear in the main banner. The announcement appears below it.</p>
          {[['heading', 'Heading', 100], ['summary', 'Exam overview', 600], ['announcement', 'Announcement (optional)', 500]].map(([key, label, maxLength]) => {
            const Tag = key === 'heading' ? 'input' : 'textarea';
            return <label key={key} className="block text-xs font-semibold text-teal-900">{label}
              <Tag className={field} value={form[key]} maxLength={maxLength} required={key !== 'announcement'}
                onChange={event => setForm({ ...form, [key]: event.target.value })} />
            </label>;
          })}
          <button type="submit" disabled={busy} className="min-h-9 rounded-lg bg-teal-800 px-3 text-xs font-semibold text-white hover:bg-teal-900 disabled:opacity-50">{busy ? 'Saving…' : 'Save dashboard'}</button>
        </form>
      ) : !error && <p role="status" className="text-sm text-slate-300">Loading dashboard settings…</p>}
    </section>
  );
}
