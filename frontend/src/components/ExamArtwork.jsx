import React from 'react';
import { GraduationCap } from 'lucide-react';

function Computer() {
  return (
    <>
      <ellipse cx="54" cy="82" rx="43" ry="5" fill="#c7d2fe" opacity=".55" />
      <path d="M16 71V27q0-6 6-6l54-7q6-.6 7 5v45L73 75z" fill="#4338ca" />
      <path d="M20 71V28q0-6 6-6l54-7q6-.6 6 5v46L76 77z" fill="#6366f1"/>
      <path d="M25 64V29q0-2 2-2l52-6q2 0 2 2v37z" fill="#eef2ff"/>
      <path d="M23 29q0-4 4-4l52-6q4-.5 4 3v38l-60 6Z" fill="#312e81"/>
      <path d="M26 30q0-2 2-2l50-6q2 0 2 2v33l-54 6Z" fill="#e0e7ff"/>
      <path d="m16 70 70-6 16 10v4q-.3 3-5 3L35 85q-4 0-7-2L16 74Z" fill="#4338ca"/>
      <path d="m16 70 70-6 16 10q2 2-4 2l-62 5q-4 0-7-2Z" fill="#a5b4fc"/>
      <path d="m29 71 52-4 8 5-52 4Z" fill="#6366f1"/>
      <path d="m53 76 16-1 3 2-16 1Z" fill="#e0e7ff"/>
      <g transform="translate(37 34) skewY(-6)" fill="none" stroke="#4f46e5" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3.8">
        <path d="m8 6-7 6 7 6M25 6l7 6-7 6m-5-16-7 20"/>
      </g>
      <path d="M7 33v11m-5-5.5h10m81-1v7m-3.5-3.5h7" stroke="#818cf8" strokeWidth="2.4" strokeLinecap="round"/>
      <circle cx="12" cy="55" r="2" fill="#a5b4fc"/>
      <path d="M92 8q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9" fill="#818cf8"/>
    </>
  );
}

function Institution() {
  return (
    <>
      <ellipse cx="55" cy="84" rx="46" ry="4" fill="#99dfcf" opacity=".5" />
      <path fill="#34b399" d="M53 6q6-3 11 0t10-1v11q-4 3-10 1t-11 0z" />
      <path d="M53 6v18" stroke="#0f766e" strokeWidth="2.5" strokeLinecap="round" />
      <path fill="#a7f3d0" d="M20 41h66v32H20z" />
      <path fill="#0d9488" d="M22 42h63v32H22z" />
      {[22, 40, 58, 76].map(x => (
        <g key={x} transform={'translate(' + x + ' 44)'}>
          <path fill="#ddfff4" d="M0 0h9v28H0z" />
          <path fill="#6ee7c3" d="M6 1h3v27H6z" />
          <path fill="#34c6a1" d="M-2 0h13v4H-2zM-2 25h13v4H-2z" />
        </g>
      ))}
      <path fill="#14b89c" d="M13 39 53 17l40 22v4H13z"/>
      <path fill="#0f766e" d="M13 40h80v4H13z"/>
      <path fill="#99f6d6" d="m24 37 29-15 29 15Z"/>
      <circle cx="53" cy="31.5" r="3.3" fill="#0d9488"/>
      <path fill="#34c6a1" d="M17 72h73v5H17z" />
      <path fill="#14b89c" d="M13 76h81v5H13z" />
      <rect x="9" y="80" width="89" height="4.5" rx="1.6" fill="#0f766e"/>
      <path d="M94 49v9m-4.5-4.5h9M9 58v6m-3-3h6" stroke="#34d3a6" strokeWidth="2.4" strokeLinecap="round"/>
      <path d="M19 13q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9" fill="#34d3a6"/>
    </>
  );
}

export default function ExamArtwork({ examId }) {
  if (examId !== 'ssc_chsl' && examId !== 'gate_cs') return <GraduationCap className="landing-artwork" aria-hidden="true" />;
  return (
    <svg className="landing-artwork" viewBox="0 0 106 94" aria-hidden="true">
      {examId === 'gate_cs' ? <Computer /> : <Institution />}
    </svg>
  );
}
