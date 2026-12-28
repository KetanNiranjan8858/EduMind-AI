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
    <dl className="grid min-w-0 grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
      {values.map(([label, value]) => (
        <div key={label} className="grid min-w-0 grid-cols-[minmax(6.75rem,0.8fr)_minmax(0,1.2fr)] items-baseline gap-1 border-b border-line py-3 sm:block">
          <dt className="text-xs font-semibold text-body">{label}</dt>
          <dd className="break-words text-sm font-semibold text-ink sm:mt-1">{value || 'Not set'}</dd>
        </div>
      ))}
    </dl>
  );
}
