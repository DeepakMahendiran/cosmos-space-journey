import gsap from 'gsap';

import { createScene }                           from './scene.js';
import { createCamera, updateCamera }            from './camera.js';
import { createRenderer }                        from './renderer.js';
import { createLights }                          from './lights.js';
import { createStarField }                       from './stars.js';
import { createSpaceEnvironment }                from './space-env.js';
import { initResizeHandler }                     from './resize.js';
import { startLoop, registerUpdater }            from './animation.js';
import { initInput, updateSmoothedInput }        from './input.js';
import { createEarth }                           from './earth.js';
import { createDistantPlanets }                  from './scenes/planets.js';
import { initHeroAnimations }                    from './hero.js';
import { initNavbar }                            from './navbar.js';
import { initScrollJourney, updateScrollJourney } from './scroll/scroll.js';
import { initAudio }                               from './audio/index.js';
import { initAudioDebugPanel }                     from './audio/debug.js';

// ── Scroll Indicator Lifecycle ────────────────────────────────
function initScrollIndicator() {
  const indicator = document.getElementById('scroll-indicator');
  if (!indicator) return;

  const onScroll = () => {
    if (window.scrollY > 10) {
      gsap.to(indicator, {
        opacity: 0,
        duration: 0.8,
        onComplete: () => indicator.remove()
      });
      window.removeEventListener('scroll', onScroll);
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
}


// ── DOM References ────────────────────────────────────────────
const canvasContainer = document.getElementById('canvas-container');
const loadingScreen   = document.getElementById('loading-screen');
const progressFill    = document.getElementById('progress-fill');
const progressLabel   = document.getElementById('progress-label');

// ── Loading Helpers ───────────────────────────────────────────

// Mission initialization phase labels
const MISSION_STEPS = [
  { pct: 8,   label: 'INITIALIZING NAVIGATION' },
  { pct: 28,  label: 'CALIBRATING STAR MAP' },
  { pct: 50,  label: 'CHECKING PROPULSION' },
  { pct: 75,  label: 'ESTABLISHING COMMS' },
  { pct: 100, label: 'MISSION READY' },
];

function setProgress(pct, label) {
  progressFill.style.width = `${pct}%`;
  
  const newText = label || (pct < 100 ? `INITIALIZING... ${Math.round(pct)}%` : 'MISSION READY');
  if (progressLabel.textContent !== newText) {
    gsap.to(progressLabel, { opacity: 0, duration: 0.15, onComplete: () => {
      progressLabel.textContent = newText;
      gsap.to(progressLabel, { opacity: 1, duration: 0.25 });
    }});
  }

  loadingScreen
    .querySelector('[role=progressbar]')
    ?.setAttribute('aria-valuenow', Math.round(pct));
}

function hideLoadingScreen() {
  gsap.to(loadingScreen, {
    opacity:    0,
    duration:   1.4,
    ease:       'power2.inOut',
    onComplete: () => { loadingScreen.classList.add('hidden'); },
  });
}

function simulateLoading() {
  return new Promise((resolve) => {
    let cumDelay = 0;
    MISSION_STEPS.forEach(({ pct, label }, i) => {
      const delay = 80 + i * 120;
      cumDelay += delay;
      setTimeout(() => {
        setProgress(pct, label);
        if (i === MISSION_STEPS.length - 1) setTimeout(resolve, 300);
      }, cumDelay);
    });
  });
}

// ── Main Init ─────────────────────────────────────────────────

async function init() {
  // Force scroll to top on reload to prevent browser restoration bugs
  window.scrollTo(0, 0);
  if (history.scrollRestoration) {
    history.scrollRestoration = 'manual';
  }

  const scene    = createScene();
  const camera   = createCamera(window.innerWidth / window.innerHeight);
  const renderer = createRenderer(canvasContainer);
  createLights(scene);
  const stars    = createStarField(scene);
  const spaceEnv = createSpaceEnvironment(scene);
  const earth    = createEarth(scene);
  const planets  = createDistantPlanets(scene);

  initInput();
  initResizeHandler(renderer, camera);
  initNavbar();

  registerUpdater('input',  (_, delta) => updateSmoothedInput(delta));
  registerUpdater('stars',  (elapsed, delta) => stars.update(elapsed, delta));
  registerUpdater('space',  (elapsed, delta) => spaceEnv.update(elapsed, delta));
  registerUpdater('earth',  (elapsed, delta) => earth.update(elapsed, delta));
  registerUpdater('planets',(elapsed, delta) => planets.update(elapsed, delta));
  registerUpdater('camera', (elapsed, delta) => updateCamera(camera, elapsed, delta));
  registerUpdater('scroll', (elapsed)         => updateScrollJourney(elapsed));

  setProgress(5);
  await simulateLoading();
  await new Promise(r => setTimeout(r, 350));

  startLoop(renderer, scene, camera);
  hideLoadingScreen();

  await new Promise(r => setTimeout(r, 50));
  initHeroAnimations(earth.earthGroup, earth.atmosphereMat);

  // Initialize the unified cinematic scroll journey
  initScrollJourney({ camera, scene, fog: scene.fog, earth });
  initScrollIndicator();

  // Initialise audio architecture (non-blocking — unlocks on first scroll)
  initAudio().catch(err => console.warn('[COSMOS] Audio init failed:', err));
  
  // Initialise Audio Debug Panel (toggled via Shift+D)
  initAudioDebugPanel();

  // Inactivity Cursor Hiding
  let cursorTimer;
  function resetCursor() {
    document.body.style.cursor = 'default';
    clearTimeout(cursorTimer);
    cursorTimer = setTimeout(() => { document.body.style.cursor = 'none'; }, 3000);
  }
  window.addEventListener('mousemove', resetCursor, { passive: true });
  window.addEventListener('scroll', resetCursor, { passive: true });
  window.addEventListener('keydown', resetCursor, { passive: true });
  resetCursor();
}

init().catch(err => console.error('[COSMOS] Init failed:', err));

