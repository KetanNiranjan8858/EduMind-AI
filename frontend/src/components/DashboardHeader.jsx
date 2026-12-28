import React from 'react';
import { Flame, Layers3, Target, UserRound } from 'lucide-react';
import { followAppLink } from './LandingPage';
import mark from './edumind-mark.svg';
import ThemeToggle from './ThemeToggle';
import './DashboardHeader.css';

export default function DashboardHeader({
  studio = false, examName, onHome, onSwitch, switchPath, user, streak, onAccount, onSignIn, children, renderMobileMenu
}) {
  const SwitchIcon = studio ? Target : Layers3;
  const streakBadge = user && Number.isInteger(streak) && (
    <span className="dashboard-streak" data-tooltip="Study streak" tabIndex={0}>
      <Flame size={16} aria-hidden="true" />
      <span aria-hidden="true">{streak}<span className="dashboard-streak-label"> {streak === 1 ? 'day' : 'days'}</span></span>
      <span className="sr-only">{streak} {streak === 1 ? 'day' : 'days'} study streak</span>
    </span>
  );
  return (
    <header className={'dashboard-header ' + (studio ? 'dashboard-header-studio' : 'dashboard-header-exam')}>
      <div className="dashboard-identity">
        <a className="dashboard-logo" href="/" onClick={event => followAppLink(event, onHome)} aria-label="EduMind AI home">
          <img src={mark} alt="" width="40" height="36" />
        </a>
        <div className="dashboard-heading">
          <h1>{studio ? 'AI Studio' : 'Exam Prep'}</h1>
          <p>{studio ? 'Study workspace' : examName}</p>
        </div>
      </div>
      <a className="dashboard-switch" href={switchPath} aria-label={studio ? 'Switch to Exam Prep' : 'Switch to AI Studio'} onClick={event => followAppLink(event, onSwitch)}>
        <SwitchIcon size={15} aria-hidden="true" /> <span>{studio ? 'Exam Prep' : 'AI Studio'}</span>
      </a>
      <div className="dashboard-header-actions">
        <ThemeToggle />
        {children}
        {streakBadge}
        <button type="button" className="dashboard-account" aria-label={user ? 'My profile' : 'Sign in'}
          data-tooltip={user ? 'My profile' : undefined}
          onClick={user ? onAccount : onSignIn}>
          <UserRound size={16} aria-hidden="true" />
          <span className={user ? 'hidden sm:inline' : undefined}>{user ? user.name : 'Sign in'}</span>
        </button>
        {renderMobileMenu?.(<div className="prep-mobile-rewards">{children}{streakBadge}</div>)}
      </div>
    </header>
  );
}
