import React from 'react';
import { BookOpen, ChartNoAxesCombined, ClipboardList, House, Menu, Target } from 'lucide-react';
import { followAppLink } from '../LandingPage';
import { examPrepPath } from '../../data/examTracks';

const sections = [
  ['overview', 'Overview', House],
  ['practice', 'Practice', Target],
  ['library', 'Library', BookOpen],
  ['progress', 'Progress', ChartNoAxesCombined],
  ['tools', 'Study Tools', ClipboardList]
];

export default function ExamPrepNavigation({ examId, section, onSectionChange, mobile = false }) {
  const list = (
    <nav aria-label="Exam Prep sections" className={mobile ? 'prep-mobile-links' : 'prep-navigation'}>
      {sections.map(([id, label, Icon]) => (
        <a key={id} href={examPrepPath(examId, id)} aria-current={section === id ? 'page' : undefined}
          onClick={event => {
            event.currentTarget.closest('details')?.removeAttribute('open');
            followAppLink(event, () => onSectionChange(id, examId));
          }}>
          <Icon size={18} aria-hidden="true" /><span>{label}</span>
        </a>
      ))}
    </nav>
  );
  if (!mobile) return list;
  return (
    <details className="prep-mobile-menu" onKeyDown={event => {
      if (event.key === 'Escape') {
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary').focus();
      }
    }}>
      <summary aria-label="Open Exam Prep sections" className="dashboard-account"><Menu size={18} aria-hidden="true" /></summary>
      {list}
    </details>
  );
}
