import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowRight, BookOpen, Bookmark, Brain, ChartNoAxesColumnIncreasing,
  ChevronDown, ChevronRight, ClipboardList, Clock3, FileText, GraduationCap,
  Layers3, Menu, Shield, Sparkles, Target, Trophy, UserRound, X
} from 'lucide-react';
import './LandingPage.css';
import LandingPractice from './LandingPractice.jsx';
import LandingSupport from './LandingSupport.jsx';
import ThemeToggle from './ThemeToggle';

const compactLandingQuery = '(max-width: 767px), (hover: none) and (pointer: coarse)';

function usesCompactLanding(media) {
  const phoneScreen = Math.min(window.screen.width, window.screen.height) <= 600;
  return media.matches || (navigator.maxTouchPoints > 0 && phoneScreen);
}

const features = [
  { icon: Target, title: 'Practice and timed mocks', text: 'Drill by subject, build a custom mock, resume an attempt, and report questions for review.' },
  { icon: Sparkles, title: 'AI Tutor', text: 'Ask for a worked example or get coaching based on your weak topics and two latest papers.' },
  { icon: ChartNoAxesColumnIncreasing, title: 'Performance analytics', text: 'See accuracy, mistakes, and pace. Your profile charts 30 days of attempts, accuracy, and wrong answers.' },
  { icon: Bookmark, title: 'Revision and weak topics', text: 'Bookmark questions, review mistakes from your queue, and see which subjects need work.' },
  { icon: BookOpen, title: 'Notes and PYQ library', text: 'Find notes and previous-year question books for your exam.' },
  { icon: ClipboardList, title: 'Daily activity and tasks', text: 'See today’s question count, make a study to-do list, and set timers for reminders.' },
  { icon: Trophy, title: 'Weekly PYQ challenge', text: 'Attempt the published weekly challenge and track your best score.' },
  { icon: FileText, title: 'Document-based study', text: 'Organise notes and files in the Studio, chat with your sources, and turn them into quizzes.' }
];

export function followAppLink(event, open) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  open();
}

const previewBadges = [
  { icon: Sparkles, title: 'AI Tutor', detail: 'Work through a doubt' },
  { icon: ChartNoAxesColumnIncreasing, title: 'Practice activity', detail: 'See your progress' },
  { icon: GraduationCap, title: 'Exam Dashboard', detail: 'GATE and SSC CHSL' }
];

function DashboardPreview({ phase }) {
  const { icon: BadgeIcon, title, detail } = previewBadges[phase];
  return (
    <div className="landing-art" aria-hidden="true">
      <div className="landing-orbit landing-orbit-outer" />
      <div className="landing-orbit" />
      <div className="landing-console">
        <div className="landing-console-top">
          <span className="landing-console-mark"><Target size={23} /></span>
          <div><strong>Exam Prep</strong><small>Study dashboard</small></div>
          <span className="landing-console-dots"><i /><i /><i /></span>
        </div>
        <div className="landing-console-body">
          <div className="landing-chart">
            <div><span>Practice activity</span><ChartNoAxesColumnIncreasing size={17} /></div>
            <div className="landing-chart-bars">
              {[32, 49, 41, 66, 54, 78, 93, 70, 100].map((height, index) =>
                <i key={index} style={{ height: height + '%' }} />)}
            </div>
          </div>
          <div className="landing-console-tools">
            <span><Clock3 size={15} /> Timed mocks</span>
            <span><Bookmark size={15} /> Revision queue</span>
            <span><BookOpen size={15} /> Study library</span>
          </div>
        </div>
      </div>
      <div className="landing-float landing-float-feature">
        <span><BadgeIcon size={21} /></span><div><strong>{title}</strong><small>{detail}</small></div>
      </div>
      <div className="landing-float landing-float-progress">
        <span><Target size={21} /></span><div><strong>Weak topics</strong><small>Know what to revise</small></div>
      </div>
    </div>
  );
}

function moveSpotlight(event) {
  if (event.pointerType !== 'mouse') return;
  const area = event.currentTarget;
  const { left, top, width, height } = area.getBoundingClientRect();
  area.style.setProperty('--spot-x', (event.clientX - left) / width * 100 + '%');
  area.style.setProperty('--spot-y', (event.clientY - top) / height * 100 + '%');
}


const landingStars = Array.from({ length: 88 }, (_, index) => {
  const spread = ((index * 37 + 5) % 89) / 88;
  return {
    side: index % 2 === 0 ? -1 : 1,
    x: index % 5 < 4 ? .025 + spread * .475 : .945 + spread * .042,
    y: .05 + ((index * 59 + 11) % 89) / 100,
    size: 3 + (index * 11) % 6,
    delay: (index % 13) * .062,
    duration: 1.55 + (index % 7) * .13
  };
});

function easeStar(value) {
  const progress = Math.max(0, Math.min(1, value));
  return progress * progress * (3 - 2 * progress);
}

function LandingStars() {
  const layerRef = useRef(null);

  useEffect(() => {
    const layer = layerRef.current;
    const section = layer.parentElement;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stars = landingStars.map((star, index) => ({
      ...star, node: layer.children[index], pushX: 0, pushY: 0, opacity: 0
    }));
    let visible = false;
    let pointer = null;
    let frame = 0;
    let startedAt = null;
    let previousTime = null;

    function draw(now) {
      frame = 0;
      startedAt ??= now;
      const age = (now - startedAt) / 1000;
      const delta = previousTime === null ? 16 : Math.min(now - previousTime, 50);
      const response = 1 - Math.exp(-delta / 185);
      previousTime = now;
      const { width, height, left, top } = layer.getBoundingClientRect();

      stars.forEach((star, index) => {
        const entry = easeStar((age - star.delay) / star.duration);
        const opacity = entry * (.42 + (index % 5) * .105);
        if (star.opacity !== opacity) {
          star.node.style.opacity = opacity;
          star.opacity = opacity;
        }
        if (!opacity) return;

        const restX = star.x * width;
        const edge = star.side < 0 ? -12 : width + 12;
        const x = edge + (restX - edge) * entry + Math.sin(age * .68 + index) * 5 * entry;
        const y = height * star.y + Math.cos(age * .57 + index) * 5;
        let repelX = 0;
        let repelY = 0;

        if (pointer) {
          const dx = x - (pointer.x - left);
          const dy = y - (pointer.y - top);
          const distance = Math.hypot(dx, dy);
          const radius = 96;
          if (distance < radius) {
            const force = 60 * (1 - distance / radius) ** 2;
            repelX = distance > .1 ? dx / distance * force : star.side * force;
            repelY = distance > .1 ? dy / distance * force : 0;
          }
        }

        star.pushX += (repelX - star.pushX) * response;
        star.pushY += (repelY - star.pushY) * response;
        star.node.style.transform = 'translate3d(' + (x + star.pushX) + 'px,' + (y + star.pushY) + 'px,0)';
      });
      frame = window.requestAnimationFrame(draw);
    }

    function sync() {
      if (visible && !motion.matches) {
        if (!frame) frame = window.requestAnimationFrame(draw);
      } else {
        window.cancelAnimationFrame(frame);
        frame = 0;
        startedAt = null;
        previousTime = null;
        clearPointer();
        for (const star of stars) {
          star.pushX = 0;
          star.pushY = 0;
          star.opacity = 0;
          star.node.style.opacity = 0;
        }
      }
    }

    function trackPointer(event) {
      if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
        pointer = { x: event.clientX, y: event.clientY };
      }
    }

    function clearPointer() {
      pointer = null;
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }, { threshold: .08 });
    observer.observe(layer);
    motion.addEventListener('change', sync);
    section.addEventListener('pointermove', trackPointer, { passive: true });
    section.addEventListener('pointerleave', clearPointer);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', sync);
      section.removeEventListener('pointermove', trackPointer);
      section.removeEventListener('pointerleave', clearPointer);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return <div className="landing-stars" ref={layerRef} aria-hidden="true">
    {landingStars.map(({ size }, index) => (
      <i key={index} style={{ '--star-size': size + 'px' }} />
    ))}
  </div>;
}



const previewPoses = [
  { tilt: -15, roll: -6, pitch: 12 },
  { tilt: 3, roll: -1, pitch: 3 },
  { tilt: 14, roll: 4, pitch: 10 }
];

function tiltPreview(event) {
  if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
  const frame = event.currentTarget;
  const { width, height, left, top } = frame.getBoundingClientRect();
  const x = Math.max(-1, Math.min(1, ((event.clientX - left) / width) * 2 - 1));
  const y = Math.max(-1, Math.min(1, ((event.clientY - top) / height) * 2 - 1));
  frame.style.setProperty('--hover-x', x * 9 + 'px');
  frame.style.setProperty('--hover-y', y * 6 + 'px');
  frame.style.setProperty('--hover-pitch', -y * 6 + 'deg');
  frame.style.setProperty('--hover-yaw', x * 7 + 'deg');
  frame.style.setProperty('--hover-light-x', (x + 1) * 50 + '%');
  frame.style.setProperty('--hover-light-y', (y + 1) * 50 + '%');
}

function ScrollPreview({ storyRef }) {
  const pinRef = useRef(null);
  const frameRef = useRef(null);
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const story = storyRef.current;
    const pin = pinRef.current;
    const art = frameRef.current;
    const scenes = [...story.querySelectorAll('[data-landing-scene]')];
    const slots = scenes.map(scene => scene.querySelector('.landing-preview-slot'));
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let currentPhase = 0;

    function update() {
      frame = 0;
      const pinBox = pin.getBoundingClientRect();
      const originX = pinBox.left + pinBox.width / 2;
      const originY = pinBox.top + pinBox.height / 2;
      const artWidth = art.offsetWidth || 1;
      if (reducedMotion.matches) {
        const slot = slots[0].getBoundingClientRect();
        art.style.setProperty('--preview-x', (slot.left + slot.width / 2 - originX) + 'px');
        art.style.setProperty('--preview-y', (slot.top + slot.height / 2 - originY) + 'px');
        art.style.setProperty('--preview-scale', slot.width / artWidth);
        setPhase(0);
        currentPhase = 0;
        return;
      }

      const ranges = scenes.map(scene => {
        const box = scene.getBoundingClientRect();
        return box.top + box.height / 2;
      });
      let index = ranges.findIndex(center => center > originY) - 1;
      if (index < 0) index = ranges[0] >= originY ? 0 : scenes.length - 2;
      const start = ranges[index];
      const end = ranges[index + 1];
      const progress = Math.max(0, Math.min(1, (originY - start) / Math.max(1, end - start)));
      const movement = Math.max(0, Math.min(1, (progress - .08) / .84));
      const eased = movement * movement * (3 - 2 * movement);
      const blend = (from, to) => from + (to - from) * eased;
      const from = slots[index].getBoundingClientRect();
      const to = slots[index + 1].getBoundingClientRect();
      const fromPose = previewPoses[index];
      const toPose = previewPoses[index + 1];
      const nextPhase = index + Number(progress >= .5);
      const scale = blend(from.width, to.width) / artWidth;
      const fromY = from.top + from.height / 2 - start;
      const toY = to.top + to.height / 2 - end;
      const y = index === scenes.length - 2 && progress >= 1
        ? to.top + to.height / 2 - originY
        : blend(fromY, toY);

      art.style.setProperty('--preview-x', (blend(from.left + from.width / 2, to.left + to.width / 2) - originX) + 'px');
      art.style.setProperty('--preview-y', y + 'px');
      art.style.setProperty('--preview-scale', scale);
      art.style.setProperty('--preview-tilt', blend(fromPose.tilt, toPose.tilt) + 'deg');
      art.style.setProperty('--preview-roll', blend(fromPose.roll, toPose.roll) + 'deg');
      art.style.setProperty('--preview-pitch', blend(fromPose.pitch, toPose.pitch) + 'deg');

      if (nextPhase !== currentPhase) {
        currentPhase = nextPhase;
        setPhase(nextPhase);
      }
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }

    const observer = new ResizeObserver(schedule);
    observer.observe(story);
    scenes.forEach(scene => observer.observe(scene));
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    reducedMotion.addEventListener('change', schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      reducedMotion.removeEventListener('change', schedule);
      observer.disconnect();
    };
  }, [storyRef]);

  return (
    <div className="landing-art-rail" aria-hidden="true">
      <div className="landing-art-pin" ref={pinRef}>
        <div className="landing-art-frame" ref={frameRef} onPointerMove={tiltPreview}>
          <DashboardPreview phase={phase} />
        </div>
      </div>
    </div>
  );
}

function MobileNavigation() {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);

  function closeOnEscape(event) {
    if (open && event.key === 'Escape') {
      setOpen(false);
      trigger.current.focus();
    }
  }

  return (
    <div className="landing-menu" onKeyDown={closeOnEscape}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
      <button type="button" ref={trigger} aria-label={open ? 'Close navigation' : 'Open navigation'}
        aria-expanded={open} aria-controls="landing-links" onClick={() => setOpen(!open)}>
        {open ? <X size={24} /> : <Menu size={24} />}
      </button>
      <nav id="landing-links" hidden={!open} aria-label="Main navigation" onClick={() => setOpen(false)}>
        <a href="#dashboard-choice">Dashboards</a>
        <a href="#features">Features</a>
        <a href="#support">Support</a>
      </nav>
    </div>
  );
}

function FeatureShowcase({ compact }) {
  return (
    <section className="landing-feature-section" id="features" aria-labelledby="features-title">
      <div className="landing-wrap">
        <div className="landing-section-head">
          <h2 id="features-title">{compact ? 'Explore features' : 'Explore the dashboard features'}</h2>
        </div>
        <ul className="landing-features">
          {features.map(({ icon: Icon, title, text }) => (
            <li className="landing-feature" key={title}>
              {compact ? (
                <details>
                  <summary>
                    <span className="landing-feature-icon"><Icon size={20} aria-hidden="true" /></span>
                    {title}
                    <ChevronDown size={18} aria-hidden="true" />
                  </summary>
                  <p>{text}</p>
                </details>
              ) : (
                <>
                  <span className="landing-feature-icon"><Icon size={22} aria-hidden="true" /></span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default function LandingPage({ currentUser, examTrack, onOpenExam, onOpenStudio, onOpenProfile, onOpenAdmin, onSignIn, onSupportSignIn }) {
  const storyRef = useRef(null);
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' && usesCompactLanding(window.matchMedia(compactLandingQuery)));

  useEffect(() => {
    const media = window.matchMedia(compactLandingQuery);
    const update = () => setCompact(usesCompactLanding(media));
    media.addEventListener('change', update);
    window.addEventListener('resize', update);
    update();
    return () => {
      media.removeEventListener('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const destinations = [
    {
      id: 'exam', name: 'Exam Dashboard', path: examTrack.path, icon: GraduationCap,
      label: examTrack.name, subtitle: 'Timed mocks, past papers and revision', description: 'Practise by subject, take timed mocks, and review your results.', open: onOpenExam
    },
    {
      id: 'studio', name: 'AI Studio', path: '/studio', icon: Layers3, theme: 'violet',
      label: 'Personal workspace', subtitle: 'Chat with your notes and create quizzes', description: 'Upload study material, chat with your sources, and create custom assessments.', open: onOpenStudio
    }
  ];

  return (
    <div id="landing-top" className={compact ? 'landing-page landing-compact' : 'landing-page'}>
      <a href="#dashboard-choice" className="landing-skip">Skip to dashboards</a>
      <div className="landing-dark landing-nav-shell" onPointerMove={compact ? undefined : moveSpotlight}>
        <header className="landing-nav landing-wrap">
          <a className="landing-brand" href="/" aria-label="EduMind AI home">
            <span><Brain size={21} aria-hidden="true" /></span>
            <span className="landing-name">EduMind<span className="landing-ai">AI</span></span>
          </a>
          {!compact && <nav aria-label="Main navigation">
            <a href="#dashboard-choice">Dashboards</a>
            <a href="#features">Features</a>
          </nav>}
          <div className="landing-nav-actions">
            <ThemeToggle />
            {currentUser
              ? <a className="landing-account" href="/profile" onClick={event => followAppLink(event, onOpenProfile)}>
                  {compact ? 'Profile' : <><UserRound size={16} /> My profile</>}
                </a>
              : <button className="landing-account" type="button" onClick={onSignIn}>
                  {!compact && <UserRound size={16} />} Sign in
                </button>}
            {compact && <MobileNavigation />}
          </div>
        </header>
      </div>

      <main className="landing-story">
        <div className="landing-preview-story" ref={storyRef}>
          {!compact && <ScrollPreview storyRef={storyRef} />}
          <section className="landing-dark landing-scene" data-landing-scene onPointerMove={compact ? undefined : moveSpotlight} aria-labelledby="landing-title">
            <div className="landing-hero landing-wrap">
              <div className="landing-hero-copy">
                <p className="landing-kicker">
                  {compact ? <GraduationCap size={18} aria-hidden="true" /> : <span />} GATE CS / IT &amp; SSC CHSL
                </p>
                <h1 id="landing-title">Study with a<br /> <em>clear plan.</em></h1>
                <p className="landing-lead">{compact
                  ? 'Turn notes into quizzes, take timed mocks and see what to revise next.'
                  : 'Practice for your exam, find the topics costing you marks, and decide what to study next.'}</p>
                <div className="landing-actions">
                  {currentUser
                    ? <a className="landing-primary" href={examTrack.path} onClick={event => followAppLink(event, onOpenExam)}>
                        Open Exam Prep {!compact && <ArrowRight size={18} />}
                      </a>
                    : <button className="landing-primary" type="button" onClick={onSignIn}>
                        {compact ? 'Start studying' : <>Sign in to study <ArrowRight size={18} /></>}
                      </button>}
                  <a className="landing-secondary" href="#dashboard-choice">
                    {compact ? 'Dashboards' : <>Choose a dashboard <ArrowDown size={15} /></>}
                  </a>
                </div>
              </div>
              {compact ? <LandingPractice /> : (
                <figure className="landing-hero-figure">
                  <div className="landing-preview-slot" aria-hidden="true" />
                  <figcaption className="landing-preview-caption">
                    <strong>Inside Exam Prep</strong>
                    <p>The activity chart shows your recent practice. Use the revision queue to revisit bookmarks and topics you struggled with.</p>
                  </figcaption>
                </figure>
              )}
            </div>
          </section>

          {!compact && (
            <div className="landing-center landing-dark landing-scene" data-landing-scene aria-hidden="true" onPointerMove={moveSpotlight}>
              <div className="landing-preview-slot" />
            </div>
          )}

          <section className="landing-dashboards landing-scene" data-landing-scene id="dashboard-choice" aria-labelledby="dashboard-title">
            {!compact && <LandingStars />}
            <div className="landing-split landing-wrap">
              {!compact && <div className="landing-preview-slot" aria-hidden="true" />}
              <div className="landing-panel">
                <div className="landing-section-head">
                  <h2 id="dashboard-title">Choose your dashboard</h2>
                  {!compact && <p>Open your exam tools or study with your own materials.</p>}
                </div>
                <div className="landing-destinations">
                  {destinations.map(({ id, name, path, icon: Icon, theme, label, subtitle, description, open }) => (
                    <a className={theme ? 'landing-destination landing-theme-' + theme : 'landing-destination'} key={id} href={path}
                      onClick={event => followAppLink(event, open)}>
                      <span className="landing-tile-icon"><Icon size={25} aria-hidden="true" /></span>
                      <div>
                        {!compact && <span className="landing-card-label">{label}</span>}
                        <h3>{name}</h3>
                        <p>{compact ? subtitle : description}</p>
                      </div>
                      {compact ? <ChevronRight size={20} aria-hidden="true" /> :
                        <span className="landing-card-arrow" aria-hidden="true"><span>Open</span><ArrowRight size={15} /></span>}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>

        <FeatureShowcase compact={compact} />
        <section id="support" className="landing-support-section" aria-label="Candidate support">
          <div className="landing-wrap">
            <LandingSupport currentUser={currentUser} examId={examTrack.id} onSignIn={onSupportSignIn} />
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-wrap landing-footer-layout">
          <div className="landing-footer-about">
            <a className="landing-footer-brand" href="/" aria-label="EduMind AI home"><Brain size={21} aria-hidden="true" /> EduMind AI</a>
            <p>Prepare for GATE CS / IT or SSC CHSL with timed mocks, an AI tutor, and tools to review your mistakes. In AI Studio, turn your own notes and files into practice quizzes.</p>
          </div>
          <nav aria-labelledby="footer-exam-heading">
            <h2 id="footer-exam-heading">Exam Prep</h2>
            <a href={examTrack.path} onClick={event => followAppLink(event, onOpenExam)}>Open {examTrack.name}</a>
            <a href={examTrack.path + '/library'} onClick={event => followAppLink(event, () => onOpenExam('library'))}>Notes &amp; PYQ library</a>
            <a href="#features">Explore features</a>
          </nav>
          <nav aria-labelledby="footer-workspace-heading">
            <h2 id="footer-workspace-heading">Workspace</h2>
            <a href="/studio" onClick={event => followAppLink(event, onOpenStudio)}>AI Studio</a>
            <a href="/profile" onClick={event => followAppLink(event, onOpenProfile)}>My Profile</a>
            {compact && <a href="#landing-top">Back to top</a>}
            {currentUser?.role === 'admin' && <a href="/admin" onClick={event => followAppLink(event, onOpenAdmin)}><Shield size={15} aria-hidden="true" /> Admin portal</a>}
          </nav>
        </div>
      </footer>
    </div>
  );
}
