import React, { useEffect, useState } from 'react';
import { ArrowLeft, GraduationCap, LogOut, Pencil, UserRound } from 'lucide-react';
import { fetchOwnStudentProfile, updateOwnStudentProfile } from '../utils/api';
import { candidateExamTracks, examDashboardStatus, profileExamTrack } from '../data/examTracks';
import { formatTime } from '../utils/helpers';
import StudentProfileFields from './StudentProfileFields';
import ProfileActivityChart from './ProfileActivityChart';
import ProfileActivityCalendar from './ProfileActivityCalendar';
import ThemeToggle from './ThemeToggle';

const card = 'prep-surface space-y-4 p-4 sm:p-5';
const action = 'prep-secondary';
const primary = 'prep-primary';
const field = 'block min-h-10 w-full rounded-lg border border-sand-300 bg-white px-2.5 text-sm text-slate-100 focus-visible:outline-teal-800';

export default function StudentProfileDashboard({ student, progress, activityNow, onBack, onSignIn, onSignOut, onUpdated, onOpenExam }) {
  const [details, setDetails] = useState(null);
  const [fetchError, setFetchError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [form, setForm] = useState(null);
  const [examChoice, setExamChoice] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const canEditEmail = student?.role === 'student' && student?.authProvider === 'local';
  const selectedExam = profileExamTrack(student?.targetExam);
  const exams = candidateExamTracks();
  const currentSelection = exams.some(exam => exam.id === selectedExam?.id) ? selectedExam.id : '';
  const emailChanged = canEditEmail && form && form.email.trim().toLowerCase() !== student.email;

  useEffect(() => {
    if (!student) return;
    let active = true;
    setFetchError('');
    fetchOwnStudentProfile().then(result => { if (active) setDetails(result); })
      .catch(err => { if (active) setFetchError(err.message); });
    return () => { active = false; };
  }, [student?.id, refresh]);

  async function openDashboard(event) {
    event.preventDefault();
    const exam = exams.find(track => track.id === (examChoice ?? currentSelection));
    if (!exam || saving || examDashboardStatus(exam.id) !== 'visible') return;
    if (exam.id === selectedExam?.id) return onOpenExam(exam.id);
    setSaving(true);
    setError('');
    try {
      const { user } = await updateOwnStudentProfile({ targetExam: exam.name });
      onUpdated(user);
      onOpenExam(exam.id);
    } catch (err) {
      setError(err.message || 'Could not save your exam selection.');
    } finally {
      setSaving(false);
    }
  }

  function openEditor() {
    setNotice('');
    setError('');
    setForm({
      name: student.name || '', email: student.email || '', mobileNumber: (student.mobileNumber || '').replace(/^\+91(?=[0-9]{10}$)/, ''),
      targetExam: student.targetExam || '', currentPassword: ''
    });
  }

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      const { name, mobileNumber, targetExam } = form;
      const { user } = await updateOwnStudentProfile({
        name, targetExam, ...(mobileNumber ? { mobileNumber } : {}),
        ...(emailChanged ? { email: form.email.trim().toLowerCase(), currentPassword: form.currentPassword } : {})
      });
      const exam = profileExamTrack(user.targetExam);
      onUpdated(user);
      setExamChoice(null);
      if (exam && exam.id !== selectedExam?.id && examDashboardStatus(exam.id) === 'visible') onOpenExam(exam.id);
      setForm(null);
      setNotice('Profile updated.');
    } catch (err) {
      setError(err.message || 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  }

  function input(label, name, props = {}) {
    return (
      <label className="min-w-0 space-y-1 text-xs font-semibold text-teal-900">
        <span>{label}</span>
        <input className={field} value={form[name]} onChange={event => setForm({ ...form, [name]: event.target.value })} {...props} />
      </label>
    );
  }

  const earlier = details?.attempts || [];
  const prepAttempts = earlier.filter(attempt => attempt.category === 'examprep');
  return (
    <div className="prep-dashboard prep-profile min-h-dvh text-slate-100">
      <header className="border-b border-sand-300 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-5">
          <button type="button" className={action} onClick={onBack}><ArrowLeft className="h-4 w-4" /> Back</button>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            {student && <button type="button" className={action} onClick={onSignOut}><LogOut className="h-4 w-4" /> Sign out</button>}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-3 p-3 sm:space-y-4 sm:p-5">
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-800 text-white"><UserRound aria-hidden="true" className="h-5 w-5" /></span>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-teal-900">My Profile</h1>
                {student && <p className="break-words text-sm text-slate-300">{student.name}</p>}
              </div>
            </div>
            {student && !form && <button type="button" className={action} onClick={openEditor}><Pencil className="h-4 w-4" /> Edit profile</button>}
          </div>
          {!student ? (
            <div className="space-y-2">
              <p className="text-sm text-slate-300">Sign in to view your profile and study activity.</p>
              <button type="button" className={primary} onClick={onSignIn}>Sign in</button>
            </div>
          ) : form ? (
            <form onSubmit={save} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                {input('Full name', 'name', { required: true, maxLength: 150, autoComplete: 'name' })}
                {input('Mobile number (10 digits)', 'mobileNumber', {
                  type: 'tel', autoComplete: 'tel-national', inputMode: 'numeric', pattern: '[0-9]{10}', required: student.role === 'student'
                })}
                <label className="min-w-0 space-y-1 text-xs font-semibold text-teal-900">Target exam
                  <select className={field} value={profileExamTrack(form.targetExam)?.name || form.targetExam}
                    onChange={event => setForm({ ...form, targetExam: event.target.value })}>
                    {exams.map(exam => <option key={exam.id} value={exam.name}>{exam.name}{examDashboardStatus(exam.id) === 'coming-soon' ? ' (coming soon)' : ''}</option>)}
                    {!exams.some(exam => exam.id === profileExamTrack(form.targetExam)?.id) && <option value={form.targetExam}>{form.targetExam}</option>}
                  </select>
                </label>
                {input('Sign-in email', 'email', { type: 'email', required: true, readOnly: !canEditEmail, autoComplete: 'email' })}
                {emailChanged && input('Current password', 'currentPassword', { type: 'password', required: true, maxLength: 256, autoComplete: 'current-password' })}
              </div>
              {error && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-sm text-rose-800">{error}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={primary} disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
                <button type="button" className={action} disabled={saving} onClick={() => setForm(null)}>Cancel</button>
              </div>
            </form>
          ) : <>
            <details className="profile-details">
              <summary>Account details</summary>
              <StudentProfileFields student={student} />
            </details>
            <form onSubmit={openDashboard} className="flex flex-wrap items-end gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3">
              <label className="min-w-0 flex-1 space-y-1 text-sm font-semibold text-teal-900 sm:flex-none">
                <span className="flex items-center gap-2"><GraduationCap size={17} aria-hidden="true" /> Select exam</span>
                <select className={field} value={examChoice ?? currentSelection} onChange={event => setExamChoice(event.target.value)} required>
                  <option value="" disabled>Choose an exam</option>
                  {exams.map(exam => <option key={exam.id} value={exam.id} disabled={examDashboardStatus(exam.id) !== 'visible'}>{exam.name}{examDashboardStatus(exam.id) === 'coming-soon' ? ' (coming soon)' : ''}</option>)}
                </select>
              </label>
              <button type="submit" className={primary} disabled={saving || examDashboardStatus(examChoice ?? currentSelection) !== 'visible'}>{saving ? 'Saving…' : 'Open dashboard'}</button>
            </form>
            {error && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-sm text-rose-800">{error}</p>}
          </>}
          {notice && <p role="status" className="rounded-lg bg-teal-50 p-2 text-sm text-teal-900">{notice}</p>}
        </section>

        {student && <>
          {details && <>
          <ProfileActivityCalendar attempts={prepAttempts} activity={details?.practiceActivity} progress={progress} now={activityNow} />
          <ProfileActivityChart attempts={prepAttempts} activity={details?.practiceActivity} progress={progress} />
          </>}
          <section className={card}>
            <h2 className="text-sm font-bold">Exam history</h2>
            {!details && !fetchError && <p role="status" className="text-sm text-slate-300">Loading exam history…</p>}
            {fetchError && <p role="alert" className="text-sm text-rose-800">{fetchError} <button type="button" className="font-semibold underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></p>}
            {details && (
              <dl className="grid grid-cols-2 gap-2 rounded-xl bg-cream-50 p-3 text-xs sm:grid-cols-4">
                <div><dt className="text-slate-300">Completed exams</dt><dd className="font-bold">{details.summary.totalTests}</dd></div>
                <div><dt className="text-slate-300">Exam questions attempted</dt><dd className="font-bold">{details.summary.totalAttempted}</dd></div>
                <div><dt className="text-slate-300">Average exam accuracy</dt><dd className="font-bold">{details.summary.avgAccuracy}%</dd></div>
                <div><dt className="text-slate-300">Time in exams</dt><dd className="font-bold">{formatTime(details.summary.totalTimeSpent)}</dd></div>
              </dl>
            )}
            {details && (earlier.length === 0 ? <p className="text-sm text-slate-300">No exam attempts yet.</p> : (
              <ul className="divide-y divide-sand-300">
                {earlier.map(attempt => (
                  <li key={attempt.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0 break-words font-semibold">{attempt.quizTitle}</span>
                    <span className="text-xs text-slate-300">
                      {attempt.attemptedCount}/{attempt.totalQuestions} attempted · {attempt.overallPercentage}% score
                      {attempt.submittedAt && ' · ' + new Date(attempt.submittedAt).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            ))}
          </section>
        </>}
      </main>
    </div>
  );
}
