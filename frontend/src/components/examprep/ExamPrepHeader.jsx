import React from 'react';
import { BookOpen, ChartNoAxesCombined, ClipboardList, House, Target } from 'lucide-react';
import DashboardHeader from '../DashboardHeader';
import { followAppLink } from '../LandingPage';
import { examPrepPath } from '../../data/examTracks';

const sections = [
  ['overview', 'Overview', House],
  ['practice', 'Practice', Target],
  ['library', 'Library', BookOpen],
  ['progress', 'Progress', ChartNoAxesCombined],
  ['tools', 'Study Tools', ClipboardList]
];

export default function ExamPrepHeader({ exam, currentUser, streak, onReturnToStudio, onReturnHome, onOpenAccount, section, onSectionChange }) {
  return (
    <>
      <DashboardHeader examName={exam.name} onHome={onReturnHome} user={currentUser} streak={streak}
        onAccount={onOpenAccount} switchPath="/studio" onSwitch={onReturnToStudio} />
      <nav aria-label="Exam Prep sections" className="prep-navigation">
        <div className="prep-navigation-links">
          {sections.map(([id, label, Icon]) => (
            <a key={id} href={examPrepPath(exam.id, id)} aria-current={section === id ? 'page' : undefined}
              onClick={event => followAppLink(event, () => onSectionChange(id))}>
              <Icon size={17} aria-hidden="true" /><span>{label}</span>
            </a>
          ))}
        </div>
      </nav>
    </>
  );
}
