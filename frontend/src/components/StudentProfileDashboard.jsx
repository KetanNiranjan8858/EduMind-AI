import React, { useEffect, useState } from 'react';
import { ArrowLeft, GraduationCap, LogOut, Pencil, UserRound } from 'lucide-react';
import { fetchOwnStudentProfile, updateOwnStudentProfile } from '../utils/api';
import { candidateExamTracks, examDashboardStatus, profileExamTrack } from '../data/examTracks';
import { formatTime } from '../utils/helpers';
import StudentProfileFields from './StudentProfileFields';
import ProfileActivityChart from './ProfileActivityChart';
import ProfileActivityCalendar from './ProfileActivityCalendar';
import ThemeToggle from './ThemeToggle';

const card = 'space-y-5 py-5';
const action = 'prep-secondary';
const primary = 'prep-primary';
const field = 'ui-field block w-full text-sm';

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
    if (!exam || saving) return;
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
      if (exam && exam.id !== selectedExam?.id) onOpenExam(exam.id);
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
      <label className="min-w-0 space-y-1 text-xs font-semibold text-ink">
        <span>{label}</span>
        <input className={field} value={form[name]} onChange={event => setForm({ ...form, [name]: event.target.value })} {...props} />
      </label>
    );
  }

  const earlier = details?.attempts || [];
  const prepAttempts = earlier.filter(attempt => attempt.category === 'examprep');
  return (
    <div className="prep-dashboard prep-profile min-h-dvh text-ink">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-5">
          <button type="button" className={action} onClick={onBack}><ArrowLeft className="h-4 w-4" /> Back</button>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            {student && <button type="button" className={action} onClick={onSignOut}><LogOut className="h-4 w-4" /> Sign out</button>}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-5 p-4 sm:space-y-6 sm:p-6">
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-button text-white"><UserRound aria-hidden="true" className="h-5 w-5" /></span>
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-ink">My Profile</h1>
                {student && <p className="break-words text-sm text-body">{student.name}</p>}
              </div>
            </div>
            {student && !form && <button type="button" className={action} onClick={openEditor}><Pencil className="h-4 w-4" /> Edit profile</button>}
          </div>
          {!student ? (
            <div className="space-y-2">
              <p className="text-sm text-body">Sign in to view your profile and study activity.</p>
              <button type="button" className={primary} onClick={onSignIn}>Sign in</button>
            </div>
          ) : form ? (
            <form onSubmit={save} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                {input('Full name', 'name', { required: true, maxLength: 150, autoComplete: 'name' })}
                {input('Mobile number (10 digits)', 'mobileNumber', {
                  type: 'tel', autoComplete: 'tel-national', inputMode: 'numeric', pattern: '[0-9]{10}', required: student.role === 'student'
                })}
                <label className="min-w-0 space-y-1 text-xs font-semibold text-ink">Target exam
                  <select className={field} value={profileExamTrack(form.targetExam)?.name || form.targetExam}
                    onChange={event => setForm({ ...form, targetExam: event.target.value })}>
                    {exams.map(exam => <option key={exam.id} value={exam.name}>{exam.name}{examDashboardStatus(exam.id) === 'coming-soon' ? ' (coming soon)' : ''}</option>)}
                    {!exams.some(exam => exam.id === profileExamTrack(form.targetExam)?.id) && <option value={form.targetExam}>{form.targetExam}</option>}
                  </select>
                </label>
                {input('Sign-in email', 'email', { type: 'email', required: true, readOnly: !canEditEmail, autoComplete: 'email' })}
                {emailChanged && input('Current password', 'currentPassword', { type: 'password', required: true, maxLength: 256, autoComplete: 'current-password' })}
              </div>
              {error && <p role="alert" className="rounded-lg bg-error-wash p-2 text-sm text-error">{error}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className={primary} disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
                <button type="button" className={action} disabled={saving} onClick={() => setForm(null)}>Cancel</button>
              </div>
            </form>
          ) : <>
            <StudentProfileFields student={student} />
            <form onSubmit={openDashboard} className="flex flex-wrap items-end gap-3 rounded-xl bg-wash p-4">
              <label className="min-w-0 basis-full space-y-1 text-sm font-semibold text-ink sm:basis-auto">
                <span className="flex items-center gap-2"><GraduationCap size={17} aria-hidden="true" /> Select exam</span>
                <select className={field} value={examChoice ?? currentSelection} onChange={event => setExamChoice(event.target.value)} required>
                  <option value="" disabled>Choose an exam</option>
                  {exams.map(exam => <option key={exam.id} value={exam.id}>{exam.name}{examDashboardStatus(exam.id) === 'coming-soon' ? ' (coming soon)' : ''}</option>)}
                </select>
              </label>
              <button type="submit" className={primary} disabled={saving}>{saving ? 'Saving...' : 'Open dashboard'}</button>
            </form>
            {error && <p role="alert" className="rounded-lg bg-error-wash p-2 text-sm text-error">{error}</p>}
          </>}
          {notice && <p role="status" className="rounded-lg bg-wash p-2 text-sm text-ink">{notice}</p>}
        </section>

        {student && <>
          <ProfileActivityCalendar attempts={prepAttempts} activity={details?.practiceActivity} progress={progress} now={activityNow} />
          <ProfileActivityChart attempts={prepAttempts} activity={details?.practiceActivity} progress={progress} />
          <section className={card}>
            <h2 className="text-lg font-bold">Exam history</h2>
            {!details && !fetchError && <p role="status" className="text-sm text-body">Loading exam history…</p>}
            {fetchError && <p role="alert" className="text-sm text-error">{fetchError} <button type="button" className="font-semibold underline" onClick={() => setRefresh(value => value + 1)}>Retry</button></p>}
            {details && (
              <dl className="metric-strip profile-summary grid grid-cols-2 text-sm sm:grid-cols-4">
                <div><dt className="text-body">Completed exams</dt><dd className="font-bold">{details.summary.totalTests}</dd></div>
                <div><dt className="text-body">Exam questions attempted</dt><dd className="font-bold">{details.summary.totalAttempted}</dd></div>
                <div><dt className="text-body">Average exam accuracy</dt><dd className="font-bold">{details.summary.avgAccuracy}%</dd></div>
                <div><dt className="text-body">Time in exams</dt><dd className="font-bold">{formatTime(details.summary.totalTimeSpent)}</dd></div>
              </dl>
            )}
            {details && (earlier.length === 0 ? <p className="text-sm text-body">No exam attempts yet.</p> : (
              <ul className="divide-y divide-line">
                {earlier.map(attempt => (
                  <li key={attempt.id} className="flex flex-wrap items-start justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0 break-words font-semibold">{attempt.quizTitle}</span>
                    <span className="text-xs text-body">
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
