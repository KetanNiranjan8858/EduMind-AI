import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, ArrowUp, ArrowUpRight, BookOpen, ChartNoAxesCombined, ChevronDown,
  Menu, Shield, Sparkles, Target, UserRound, X
} from 'lucide-react';
import { candidateExamTracks, examDashboardStatus } from '../data/examTracks';
import ExamArtwork from './ExamArtwork';
import LandingExamSearch from './LandingExamSearch';
import { examDescription } from '../utils/examSearch';
import LandingPreview, { HeroLines } from './LandingPreview';
import LandingPractice from './LandingPractice';
import LandingSupport from './LandingSupport';
import ThemeToggle from './ThemeToggle';
import mark from './edumind-mark.svg';
import './LandingPage.css';

const features = [
  {
    icon: Target, title: 'Targeted practice and mock tests',
    text: 'Drill one subject, build a timed mock or try the weekly challenge. Resume unfinished tests and flag questions for review.'
  },
  {
    icon: Sparkles, title: 'AI tutor and study tools',
    text: 'Ask for a worked example, get help with a weak topic or turn your own PDFs and notes into quizzes in AI Studio.'
  },
  {
    icon: ChartNoAxesCombined, title: 'Progress and daily goals',
    text: 'Track accuracy and pace across attempts. Check your daily question count, plan revision tasks and set reminders.'
  },
  {
    icon: BookOpen, title: 'Past papers and revision',
    text: 'Find notes and previous-year papers for your exam. Return to bookmarked questions and practise the ones you missed.'
  }
];

export function followAppLink(event, open) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  open();
}

function Brand() {
  return (
    <a className="landing-brand" href="#landing-top" aria-label="EduMind AI home">
      <img src={mark} width="41" height="38" alt="" />
      <span>EduMind <b>AI</b></span>
    </a>
  );
}

function Header({ currentUser, preferred, onChoose, onOpenStudio, onOpenProfile, onSignIn, onRegister }) {
  const [open, setOpen] = useState(false);
  const header = useRef(null);
  const toggle = useRef(null);

  useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia('(min-width: 901px)');
    function closeMenu() { setOpen(false); }
    function outside(event) {
      if (!header.current.contains(event.target)) closeMenu();
    }
    document.addEventListener('pointerdown', outside);
    wide.addEventListener('change', closeMenu);
    return () => {
      document.removeEventListener('pointerdown', outside);
      wide.removeEventListener('change', closeMenu);
    };
  }, [open]);

  return (
    <header ref={header} className="landing-header"
      onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={event => {
        if (open && event.key === 'Escape') {
          setOpen(false);
          toggle.current.focus();
        }
      }}>
      <div className="landing-wrap landing-bar"
        onClick={event => { if (event.target.closest('a,button') !== toggle.current) setOpen(false); }}>
        <Brand />
        <div className="landing-accounts">
          <ThemeToggle />
          {currentUser ? (
            <a className="landing-login" href="/profile" onClick={event => followAppLink(event, onOpenProfile)}>
              <UserRound size={17} aria-hidden="true" /> Profile
            </a>
          ) : <button type="button" className="landing-login" onClick={onSignIn}>Sign in</button>}
          {currentUser && preferred ? (
            <a className="landing-primary" href={preferred.path} onClick={event => followAppLink(event, () => onChoose(preferred))}>
              My dashboard <ArrowRight size={17} aria-hidden="true" />
            </a>
          ) : !currentUser && (
            <button className="landing-primary" type="button" onClick={onRegister}>
              Get started <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
          <button className="landing-menu" type="button" ref={toggle} aria-label={open ? 'Close navigation' : 'Open navigation'}
            aria-expanded={open} aria-controls="landing-links" onClick={() => setOpen(!open)}>
            {open ? <X size={23} /> : <Menu size={23} />}
          </button>
        </div>
        <nav id="landing-links" className="landing-links" aria-label="Main navigation" data-open={open}>
          <a href="#dashboard-choice">Exams</a>
          <a href="#features">Features</a>
          <a href="/studio" onClick={event => followAppLink(event, onOpenStudio)}>
            <Sparkles size={16} aria-hidden="true" /> AI Studio
          </a>
          <a href="#support">Support</a>
          {!currentUser && <button type="button" className="landing-menu-cta" onClick={onRegister}>Get started <ArrowRight size={17} /></button>}
          {currentUser && preferred && <a className="landing-menu-cta" href={preferred.path}
            onClick={event => followAppLink(event, () => onChoose(preferred))}>My dashboard <ArrowRight size={17} /></a>}
        </nav>
      </div>
    </header>
  );
}

function Hero({ exams, onChoose }) {
  return (
    <section className="landing-hero" aria-labelledby="landing-title">
      <div className="landing-backdrop"><HeroLines /></div>
      <div className="landing-wrap landing-hero-layout">
        <div className="landing-intro">
          <p className="landing-eyebrow"><Sparkles size={16} aria-hidden="true" /> AI-powered exam prep</p>
          <h1 id="landing-title">Study smarter.<br /><em>Score <span>higher.<svg aria-hidden="true" viewBox="0 0 220 16" preserveAspectRatio="none">
            <path d="M2 13Q77 -6 216 6Q222 7 218 10Q100 5 6 16Q0 16 2 13" fill="currentColor" />
          </svg></span></em></h1>
          <p className="landing-lead">Practise past papers, take timed mock tests and get AI guidance on what to revise next.</p>
          {exams.length ? <>
            <LandingExamSearch exams={exams} onChoose={onChoose} />
            <div className="landing-shortcuts">
              <span>Quick links</span>
              {exams.slice(0, 2).map(exam => (
                <a key={exam.id} href={exam.path} onClick={event => followAppLink(event, () => onChoose(exam))}>
                  {exam.name}<ArrowUpRight size={14} aria-hidden="true" />
                </a>
              ))}
            </div>
          </> : <a className="landing-primary" href="#practice-preview">Try a question <ArrowRight size={18} /></a>}
        </div>
        <LandingPreview />
      </div>
    </section>
  );
}

function ExamList({ exams, onChoose }) {
  return (
    <section className="landing-exams landing-wrap" id="dashboard-choice" aria-labelledby="exam-title">
      <div className="landing-section-heading">
        <h2 id="exam-title">Explore exams</h2>
        <a className="landing-text-link" href="#practice-preview">Try a question <ArrowRight size={17} aria-hidden="true" /></a>
      </div>
      <div className="landing-tracks">
        {exams.map(exam => (
          <a className="landing-exam" key={exam.id} data-exam={exam.id} href={exam.path}
            onClick={event => followAppLink(event, () => onChoose(exam))}>
            <ExamArtwork examId={exam.id} />
            <div>
              <h3>{exam.name}</h3>
              <p>{examDescription(exam)}</p>
            </div>
            <span><ArrowRight size={20} aria-hidden="true" /></span>
          </a>
        ))}
        {!exams.length && <p>Exam dashboards are currently unavailable. You can still practise below.</p>}
      </div>
    </section>
  );
}

function Features({ onOpenStudio }) {
  return (
    <section className="landing-features" id="features" aria-labelledby="features-title">
      <div className="landing-wrap landing-feature-layout">
        <div>
          <h2 id="features-title">Tools for every study session</h2>
          <div className="landing-feature-list">
            {features.map(({ icon: Icon, title, text }, index) => (
              <details key={title} name="study-feature" open={index === 0}>
                <summary><Icon size={21} aria-hidden="true" />{title}<ChevronDown size={18} aria-hidden="true" /></summary>
                <p>{text}</p>
              </details>
            ))}
          </div>
          <a href="/studio" className="landing-text-link" onClick={event => followAppLink(event, onOpenStudio)}>
            Open AI Studio <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
        <div id="practice-preview"><LandingPractice /></div>
      </div>
    </section>
  );
}

function Footer({ currentUser, preferred, onOpenExam, onOpenStudio, onOpenProfile, onOpenAdmin }) {
  return (
    <footer className="landing-footer">
      <div className="landing-wrap landing-footer-layout">
        <div><Brand /><p>Exam practice, mock tests and revision in one place.</p></div>
        <nav aria-labelledby="footer-exam-heading">
          <h2 id="footer-exam-heading">Exam prep</h2>
          {preferred && <>
            <a href={preferred.path} onClick={event => followAppLink(event, () => onOpenExam('overview', preferred.id))}>Open {preferred.name}</a>
            <a href={preferred.path + '/library'} onClick={event => followAppLink(event, () => onOpenExam('library', preferred.id))}>Notes &amp; PYQ library</a>
          </>}
          <a href="#features">Explore features</a>
        </nav>
        <nav aria-labelledby="footer-workspace-heading">
          <h2 id="footer-workspace-heading">Workspace</h2>
          <a href="/studio" onClick={event => followAppLink(event, onOpenStudio)}>AI Studio</a>
          <a href="/profile" onClick={event => followAppLink(event, onOpenProfile)}>My profile</a>
          {currentUser?.role === 'admin' && <a href="/admin" onClick={event => followAppLink(event, onOpenAdmin)}><Shield size={15} aria-hidden="true" />Admin portal</a>}
          <a href="#landing-top">Back to top <ArrowUp size={15} aria-hidden="true" /></a>
        </nav>
      </div>
    </footer>
  );
}

export default function LandingPage({ currentUser, examTrack, onOpenExam, onOpenStudio, onOpenProfile, onOpenAdmin, onSignIn, onRegister, onSupportSignIn }) {
  const exams = candidateExamTracks().filter(exam => examDashboardStatus(exam.id) === 'visible');
  const preferred = exams.find(exam => exam.id === examTrack.id) || exams[0];
  const onChoose = exam => onOpenExam('overview', exam.id);
  return (
    <div id="landing-top" className="landing-page">
      <a href="#dashboard-choice" className="landing-skip">Skip to exams</a>
      <Header {...{ currentUser, preferred, onChoose, onOpenStudio, onOpenProfile, onSignIn, onRegister }} />
      <main>
        <Hero exams={exams} onChoose={onChoose} />
        <ExamList exams={exams} onChoose={onChoose} />
        <Features onOpenStudio={onOpenStudio} />
        <section id="support" className="landing-wrap landing-support-section" aria-label="Candidate support">
          <LandingSupport currentUser={currentUser} examId={preferred?.id || examTrack.id} onSignIn={onSupportSignIn} />
        </section>
      </main>
      <Footer {...{ currentUser, preferred, onOpenExam, onOpenStudio, onOpenProfile, onOpenAdmin }} />
    </div>
  );
}
