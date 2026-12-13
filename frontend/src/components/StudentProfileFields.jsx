import React from 'react';

export default function StudentProfileFields({ student, coins }) {
  const values = [
    ['Full name', student.name], ['Sign-in email', student.email], ['Mobile number', student.mobileNumber], ['Candidate ID', student.candidateId],
    ['Target exam', student.targetExam || 'GATE CS / IT'],
    ['Sign-in method', student.authProvider === 'google' ? 'Google' : 'Email and password'],
    ['Member since', student.createdAt ? new Date(student.createdAt).toLocaleDateString() : null]
  ];
  if (typeof coins === 'number') values.push(['Coins earned', coins.toLocaleString()]);

  return (
    <dl className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {values.map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-xl border border-sand-300 bg-cream-50 p-3">
          <dt className="text-xs font-semibold text-slate-300">{label}</dt>
          <dd className="mt-1 break-words text-sm font-semibold text-slate-100">{value || 'Not set'}</dd>
        </div>
      ))}
    </dl>
  );
}
