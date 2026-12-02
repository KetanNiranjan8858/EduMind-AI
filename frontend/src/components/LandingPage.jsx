import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, BookOpen, Bookmark, Brain, ChartNoAxesColumnIncreasing,
  ClipboardList, Clock3, FileText, GraduationCap, Layers3, Shield, Sparkles,
  Target, Trophy, UserRound
} from 'lucide-react';
import './LandingPage.css';

const featureEffectStorageKey = 'edumind_landing_feature_effect';
const featureEffects = [
  { id: 'tilt', label: 'Tilt' },
  { id: 'layered', label: 'Layered' }
];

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
  { icon: GraduationCap, title: 'Exam Dashboard', detail: 'GATE and SSC CHSL' },
  { icon: Layers3, title: 'Study tools', detail: 'Plan your next session' }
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


const landingStars = Array.from({ length: 138 }, (_, index) => {
  const spread = ((index * 37 + 5) % 139) / 138;
  return {
    group: index < 56 ? 'shared' : index < 88 ? 'outgoing' : 'incoming',
    side: index % 2 === 0 ? -1 : 1,
    x: index % 5 < 4 ? .025 + spread * .475 : .945 + spread * .042,
    y: .05 + ((index * 59 + 11) % 139) / 155,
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
    const dashboard = section.querySelector('#dashboard-choice');
    const features = section.querySelector('#features');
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
      const { width, left, top } = layer.getBoundingClientRect();
      const dashboardBounds = dashboard.getBoundingClientRect();
      const featureBounds = features.getBoundingClientRect();
      const sceneProgress = (window.innerHeight * .63 - featureBounds.top) / (window.innerHeight * .55);
      const carried = easeStar(sceneProgress);

      stars.forEach((star, index) => {
        const handoff = easeStar((sceneProgress - (index % 9) * .035) / .72);
        const entry = easeStar((age - star.delay) / star.duration);
        const incoming = star.group === 'incoming';
        const outgoing = star.group === 'outgoing';
        const opacity = entry * (.42 + (index % 5) * .105) * (incoming ? handoff : outgoing ? 1 - handoff : 1);
        if (star.opacity !== opacity) {
          star.node.style.opacity = opacity;
          star.opacity = opacity;
        }
        if (!opacity) return;

        const arrival = incoming ? entry * handoff : entry;
        const restX = star.x * width;
        const edge = star.side < 0 ? -12 : width + 12;
        const fadeX = outgoing ? (edge - restX) * handoff * .3 : 0;
        const x = edge + (restX - edge) * arrival + fadeX + Math.sin(age * .68 + index) * 5 * arrival;
        const dashY = dashboardBounds.top - top + dashboardBounds.height * star.y;
        const featureY = featureBounds.top - top + featureBounds.height * star.y;
        const baselineY = incoming ? featureY : outgoing ? dashY : dashY + (featureY - dashY) * carried;
        const y = baselineY + Math.cos(age * .57 + index) * 5;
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
    {landingStars.map(({ size, group }, index) => (
      <i key={index} data-star-group={group} style={{ '--star-size': size + 'px' }} />
    ))}
  </div>;
}



const previewPoses = [
  { tilt: -15, roll: -6, pitch: 12 },
  { tilt: 3, roll: -1, pitch: 3 },
  { tilt: 14, roll: 4, pitch: 10 },
  { tilt: -23, roll: -8, pitch: 24 }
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
    const narrow = window.matchMedia('(max-width: 700px)');
    const dashboardPanel = scenes[2].querySelector('.landing-panel');
    const featurePanel = scenes[3].querySelector('.landing-panel');
    const featureStage = scenes[3].querySelector('.landing-feature-stage');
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
        return box.top + (scene === scenes[3] ? featureStage.offsetHeight : box.height) / 2;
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
      let y = index === scenes.length - 2 && progress >= 1
        ? to.top + to.height / 2 - originY
        : blend(fromY, toY);
      if (narrow.matches && index === 0) {
        const introY = Math.max(-45, from.top + from.height / 2 - originY);
        y = blend(introY, to.top + to.height / 2 - end);
      }
      if (narrow.matches && nextPhase >= 2) {
        // Keep the artwork above the heading while the panels are stacked.
        const panel = nextPhase === 2 ? dashboardPanel : featurePanel;
        const maxY = panel.getBoundingClientRect().top - originY - art.offsetHeight * scale / 2 - 12;
        y = Math.min(y, maxY);
      }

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

function FeatureShowcase() {
  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [featureEffect, setFeatureEffect] = useState(() => {
    try {
      return localStorage.getItem(featureEffectStorageKey) === 'layered' ? 'layered' : 'tilt';
    } catch {
      return 'tilt';
    }
  });

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    let frame = 0;

    function update() {
      frame = 0;
      const travel = section.clientHeight - stage.offsetHeight;
      if (travel <= 1) return;
      const progress = Math.max(0, Math.min(1, -section.getBoundingClientRect().top / travel));
      setActiveIndex(Math.round(progress * (features.length - 1)));
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    const observer = new ResizeObserver(schedule);
    observer.observe(section);
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      observer.disconnect();
    };
  }, []);

  function chooseFeatureEffect(effect) {
    setFeatureEffect(effect);
    try { localStorage.setItem(featureEffectStorageKey, effect); } catch {}
  }

  function showFeature(index) {
    const section = sectionRef.current;
    const travel = section.clientHeight - stageRef.current.offsetHeight;
    if (travel <= 1) {
      setActiveIndex(index);
      return;
    }
    const top = window.scrollY + section.getBoundingClientRect().top + travel * index / (features.length - 1);
    window.scrollTo({ top, behavior: 'smooth' });
  }

  return (
    <section className="landing-feature-scene landing-scene" data-landing-scene id="features"
      aria-labelledby="features-title" ref={sectionRef}>
      <div className="landing-feature-stage" ref={stageRef}>
        <div className="landing-split landing-wrap">
          <div className="landing-preview-slot" aria-hidden="true" />
          <div className="landing-panel">
            <div className="landing-section-head">
              <h2 id="features-title">Explore the dashboard features</h2>
              <div className="landing-effect-control">
                <span id="feature-effect-label">3D effect</span>
                <fieldset className="landing-effect-options" aria-labelledby="feature-effect-label">
                  {featureEffects.map(({ id, label }) => (
                    <label className="landing-effect-option" key={id}>
                      <input className="sr-only" type="radio" name="feature-effect" value={id}
                        checked={featureEffect === id} onChange={() => chooseFeatureEffect(id)} />
                      <span>{label}</span>
                    </label>
                  ))}
                </fieldset>
              </div>
            </div>
            <div className="landing-feature-viewport">
              <ol className="landing-features" id="feature-slides" data-feature-effect={featureEffect}
                style={{ '--feature-index': activeIndex }}>
                {features.map(({ icon: Icon, title, text }, index) => (
                  <li className="landing-feature-slide" key={title} aria-hidden={index !== activeIndex}>
                    <article className="landing-feature">
                      <span className="landing-feature-icon"><Icon size={24} aria-hidden="true" /></span>
                      <h3>{title}</h3>
                      <p>{text}</p>
                    </article>
                  </li>
                ))}
              </ol>
            </div>
            <div className="landing-feature-controls">
              <button type="button" aria-label="Previous feature" aria-controls="feature-slides"
                disabled={activeIndex === 0} onClick={() => showFeature(activeIndex - 1)}><ArrowLeft size={19} /></button>
              <label className="landing-feature-picker">
                <span className="sr-only">Choose a feature</span>
                <select value={activeIndex} onChange={event => showFeature(Number(event.target.value))}>
                  {features.map(({ title }, index) => <option key={title} value={index}>{title}</option>)}
                </select>
              </label>
              <p role="status" className="sr-only">Feature {activeIndex + 1} of {features.length}: {features[activeIndex].title}</p>
              <button type="button" aria-label="Next feature" aria-controls="feature-slides"
                disabled={activeIndex === features.length - 1} onClick={() => showFeature(activeIndex + 1)}><ArrowRight size={19} /></button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function LandingPage({ currentUser, examTrack, onOpenExam, onOpenStudio, onOpenProfile, onOpenAdmin, onSignIn }) {
  const storyRef = useRef(null);
  const destinations = [
    {
      id: 'exam', name: 'Exam Dashboard', path: examTrack.path, icon: GraduationCap,
      label: examTrack.name, description: 'Practise by subject, take timed mocks, and review your results.', open: onOpenExam
    },
    {
      id: 'studio', name: 'AI Studio', path: '/studio', icon: Layers3, theme: 'violet',
      label: 'Personal workspace', description: 'Upload study material, chat with your sources, and create custom assessments.', open: onOpenStudio
    }
  ];

  return (
    <div className="landing-page">
      <a href="#dashboard-choice" className="landing-skip">Skip to dashboards</a>
      <div className="landing-dark landing-nav-shell" onPointerMove={moveSpotlight}>
        <header className="landing-nav landing-wrap">
          <a className="landing-brand" href="/" aria-label="EduMind AI home"><span><Brain size={21} /></span> EduMind<span className="landing-ai">AI</span></a>
          <nav aria-label="Main navigation">
            <a href="#dashboard-choice">Dashboards</a>
            <a href="#features">Features</a>
          </nav>
          {currentUser
            ? <a className="landing-account" href="/profile" onClick={event => followAppLink(event, onOpenProfile)}><UserRound size={16} /> My profile</a>
            : <button className="landing-account" type="button" onClick={onSignIn}><UserRound size={16} /> Sign in</button>}
        </header>
      </div>

      <main className="landing-story" ref={storyRef}>
        <ScrollPreview storyRef={storyRef} />
        <section className="landing-dark landing-scene" data-landing-scene onPointerMove={moveSpotlight} aria-labelledby="landing-title">
          <div className="landing-hero landing-wrap">
            <div className="landing-hero-copy">
              <p className="landing-kicker"><span /> GATE CS / IT &amp; SSC CHSL</p>
              <h1 id="landing-title">Study with a<br /><em>clear plan.</em></h1>
              <p className="landing-lead">Practice for your exam, find the topics costing you marks, and decide what to study next.</p>
              <div className="landing-actions">
                {currentUser
                  ? <a className="landing-primary" href={examTrack.path} onClick={event => followAppLink(event, onOpenExam)}>Open Exam Prep <ArrowRight size={18} /></a>
                  : <button className="landing-primary" type="button" onClick={onSignIn}>Sign in to study <ArrowRight size={18} /></button>}
                <a className="landing-secondary" href="#dashboard-choice">Choose a dashboard <ArrowDown size={15} /></a>
              </div>
            </div>
            <figure className="landing-hero-figure">
              <div className="landing-preview-slot" aria-hidden="true" />
              <figcaption className="landing-preview-caption">
                <strong>Inside Exam Prep</strong>
                <p>The activity chart shows your recent practice. Use the revision queue to revisit bookmarks and topics you struggled with.</p>
              </figcaption>
            </figure>
          </div>
        </section>

        <div className="landing-center landing-dark landing-scene" data-landing-scene aria-hidden="true" onPointerMove={moveSpotlight}>
          <div className="landing-preview-slot" />
        </div>

        <div className="landing-star-scenes">
          <LandingStars />
          <section className="landing-dashboards landing-scene" data-landing-scene id="dashboard-choice" aria-labelledby="dashboard-title">
            <div className="landing-split landing-wrap">
              <div className="landing-preview-slot" aria-hidden="true" />
              <div className="landing-panel">
                <div className="landing-section-head">
                  <h2 id="dashboard-title">Choose your dashboard</h2>
                  <p>Open your exam tools or study with your own materials.</p>
                </div>
                <div className="landing-destinations">
                  {destinations.map(({ id, name, path, icon: Icon, theme, label, description, open }) => (
                    <a className={theme ? 'landing-destination landing-theme-' + theme : 'landing-destination'} key={id} href={path}
                      onClick={event => followAppLink(event, open)}>
                      <span className="landing-tile-icon"><Icon size={25} aria-hidden="true" /></span>
                      <div>
                        <span className="landing-card-label">{label}</span>
                        <h3>{name}</h3>
                        <p>{description}</p>
                      </div>
                      <span className="landing-card-arrow" aria-hidden="true"><span>Open</span><ArrowRight size={15} /></span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <FeatureShowcase />
        </div>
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
            {currentUser?.role === 'admin' && <a href="/admin" onClick={event => followAppLink(event, onOpenAdmin)}><Shield size={15} aria-hidden="true" /> Admin portal</a>}
          </nav>
        </div>
      </footer>
    </div>
  );
}
