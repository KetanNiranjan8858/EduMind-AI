import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, ChartNoAxesCombined, ClipboardList, FileText, House, Menu, Target } from 'lucide-react';
import SidebarToggle from '../SidebarToggle';
import { followAppLink } from '../LandingPage';
import { examPrepPath } from '../../data/examTracks';

const sections = [
  ['overview', 'Overview', House],
  ['practice', 'Practice', Target],
  ['pyq', 'PYQs', FileText],
  ['library', 'Library', BookOpen],
  ['progress', 'Progress', ChartNoAxesCombined],
  ['tools', 'Study Tools', ClipboardList]
];

export default function ExamPrepNavigation({ examId, section, onSectionChange, mobile = false, rewardsMenu }) {
  const [expanded, setExpanded] = useState(true);
  const menu = useRef(null);
  useEffect(() => {
    if (!mobile) return;
    const element = menu.current;
    const closeOutside = event => {
      if (element.open && !element.contains(event.target)) element.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [mobile]);
  const list = (
    <nav aria-label="Exam Prep sections" className={mobile ? 'prep-mobile-links' : 'prep-navigation'}
      data-collapsed={!mobile && !expanded ? true : undefined}>
      {!mobile && <SidebarToggle expanded={expanded} controls="prep-links" label="exam navigation" onToggle={() => setExpanded(value => !value)} />}
      <div id={mobile ? undefined : 'prep-links'} className="prep-links">
        {sections.map(([id, label, Icon]) => (
          <a key={id} title={!mobile && !expanded ? label : undefined} aria-label={label} href={examPrepPath(examId, id)} aria-current={section === id ? 'page' : undefined}
            onClick={event => {
              event.currentTarget.closest('details')?.removeAttribute('open');
              followAppLink(event, () => onSectionChange(id, examId));
            }}>
            <Icon size={18} aria-hidden="true" /><span>{label}</span>
          </a>
        ))}
      </div>
      {mobile && rewardsMenu}
    </nav>
  );
  if (!mobile) return list;
  return (
    <details ref={menu} className="prep-mobile-menu" onKeyDown={event => {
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
