import React from 'react';
import { BookOpen, ChartNoAxesCombined, ClipboardList, House, Target } from 'lucide-react';
import { followAppLink } from '../LandingPage';
import { examPrepPath } from '../../data/examTracks';

const sections = [
  ['overview', 'Overview', House],
  ['practice', 'Practice', Target],
  ['library', 'Library', BookOpen],
  ['progress', 'Progress', ChartNoAxesCombined],
  ['tools', 'Study Tools', ClipboardList]
];

export default function ExamPrepNavigation({ examId, section, onSectionChange }) {
  return (
    <nav aria-label="Exam Prep sections" className="prep-navigation">
      {sections.map(([id, label, Icon]) => (
        <a key={id} href={examPrepPath(examId, id)} aria-current={section === id ? 'page' : undefined}
          onClick={event => followAppLink(event, () => onSectionChange(id, examId))}>
          <Icon size={18} aria-hidden="true" /><span>{label}</span>
        </a>
      ))}
    </nav>
  );
}
