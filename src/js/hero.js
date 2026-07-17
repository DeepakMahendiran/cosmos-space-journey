/**
 * hero.js
 * ─────────────────────────────────────────────────────
 * Drives all Hero section animations and micro-interactions.
 *
 * Exports:
 *   initHeroAnimations(earthGroup, atmosphereMat)
 *     — builds the GSAP master timeline and wires interactions
 *
 * Timeline sequence:
 *   0.0s  Earth entrance (scale + rotation)
 *   0.3s  Heading — line by line, letter by letter
 *   0.9s  Subtitle fade-up
 *   1.1s  CTA button elastic entrance
 *   1.3s  Scroll indicator fade
 *   ∞     Earth float (yoyo)
 *   ∞     Atmosphere pulse (yoyo)
 *
 * Micro-interactions:
 *   • Magnetic button: cursor drags button toward it
 *   • Button arrow slides on hover
 *   • Earth slightly tilts toward cursor (handled in earth.js)
 * ─────────────────────────────────────────────────────
 */

import gsap from 'gsap';

// ── Text Splitter ─────────────────────────────────────────────

/**
 * Splits each `.hero-word` element into individual letter spans.
 * Returns a NodeList of all `.char` spans for GSAP targeting.
 *
 * @param {string} selector - CSS selector for the heading container
 * @returns {NodeList}
 */
function splitTextIntoChars(selector) {
  const container = document.querySelector(selector);
  if (!container) return [];

  container.querySelectorAll('.hero-word').forEach(word => {
    const text = word.textContent.trim();
    word.textContent = '';

    [...text].forEach(char => {
      const span = document.createElement('span');
      span.className   = 'char';
      span.textContent = char;
      // Must be inline-block for 3D transforms to work
      span.style.display = 'inline-block';
      word.appendChild(span);
    });
  });

  return container.querySelectorAll('.char');
}

// ── Floating Particles ────────────────────────────────────────

/**
 * Generates tiny floating dot particles inside the hero-left panel.
 * Pure CSS animation — zero JS overhead per frame.
 *
 * @param {string} containerId
 * @param {number} count
 */
function spawnTextParticles(containerId, count = 40) {
  const container = document.getElementById(containerId);
  if (!container) return;

  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'text-particle';

    // Mix of very small and small dots for natural field density
    const size    = Math.random() < 0.7
                    ? Math.random() * 1.5 + 0.5   // 70%: tiny (0.5–2px)
                    : Math.random() * 2.5 + 1.5;  // 30%: small (1.5–4px)
    const left    = Math.random() * 100;
    const top     = Math.random() * 100;
    const dx      = (Math.random() - 0.5) * 80;
    const dy      = (Math.random() - 0.5) * 60;
    const dur     = Math.random() * 6 + 4;    // 4–10s cycle
    const delay   = -Math.random() * dur;     // Random start phase
    const opacity = Math.random() * 0.45 + 0.08; // 0.08–0.53

    p.style.cssText = [
      `width:${size}px`,
      `height:${size}px`,
      `left:${left}%`,
      `top:${top}%`,
      `--dx:${dx}px`,
      `--dy:${dy}px`,
      `--dur:${dur}s`,          // CSS var used by both animation keyframe timings
      `animation-delay:${delay}s`,
      `opacity:${opacity}`,
    ].join(';');
    container.appendChild(p);
  }
}

// ── Magnetic Button ───────────────────────────────────────────

/**
 * Makes a button magnetically attract toward the cursor
 * when hovering nearby.
 *
 * @param {HTMLElement} btn
 */
function initMagneticButton(btn) {
  if (!btn) return;

  btn.addEventListener('mousemove', (e) => {
    const rect = btn.getBoundingClientRect();
    const cx   = rect.left + rect.width  / 2;
    const cy   = rect.top  + rect.height / 2;
    const dx   = e.clientX - cx;
    const dy   = e.clientY - cy;

    // Lift + magnetic pull + scale
    gsap.to(btn, {
      x:        dx * 0.28,
      y:        dy * 0.28 - 3,   // -3px lift on hover
      scale:    1.05,
      duration: 0.4,
      ease:     'power2.out',
    });

    // Arrow slides further right
    gsap.to(btn.querySelector('.btn-arrow'), {
      x:        10,
      duration: 0.3,
      ease:     'power2.out',
    });
  });

  btn.addEventListener('mouseleave', () => {
    gsap.to(btn, {
      x:        0,
      y:        0,
      scale:    1,
      duration: 0.7,
      ease:     'elastic.out(1, 0.55)',
    });

    gsap.to(btn.querySelector('.btn-arrow'), {
      x:        0,
      duration: 0.5,
      ease:     'elastic.out(1, 0.55)',
    });
  });

  // Press feedback — very subtle scale-down
  btn.addEventListener('mousedown', () => {
    gsap.to(btn, {
      scale:    0.97,
      duration: 0.1,
      ease:     'power2.in',
    });
  });

  btn.addEventListener('mouseup', () => {
    gsap.to(btn, {
      scale:    1.05,   // Spring back to hover state
      duration: 0.3,
      ease:     'elastic.out(1, 0.5)',
    });
  });
}

import { launchMissionCamera } from './camera.js';

// ── Status Log & Launch Sequence Helpers ─────────────────────

function startLaunchSequence(earthGroup) {
  const briefing   = document.getElementById('mission-briefing-panel');
  const cta        = document.getElementById('hero-cta');
  const overlay    = document.getElementById('mission-status-overlay');
  const logs       = document.getElementById('status-logs');
  const countdown  = document.getElementById('countdown-display');

  // Disable button clicks to prevent duplicate trigger
  const btn = document.getElementById('btn-accept-mission');
  if (btn) btn.style.pointerEvents = 'none';

  // 1. Mission panel and CTA smoothly fade away
  gsap.to([briefing, cta], {
    opacity:    0,
    y:          -15,
    duration:   0.6,
    ease:       'power2.inOut',
    onComplete: () => {
      // Hide them from layout to prevent clicks
      if (briefing) briefing.style.display = 'none';
      if (cta)      cta.style.display      = 'none';

      // 2. Display MISSION ACCEPTED overlay
      if (overlay) {
        overlay.style.display = 'flex';
        gsap.fromTo(overlay, 
          { opacity: 0, scale: 0.96 }, 
          { opacity: 1, scale: 1.0, duration: 0.5, ease: 'power2.out' }
        );
      }

      // 3. Play futuristic initialization sequence (snappy & high-tech)
      const logMessages = [
        "Navigation Systems... Online",
        "Long Range Scanner... Active",
        "Warp Core Status... Online",
        "Interstellar Mission... Locked"
      ];

      logMessages.forEach((msg, idx) => {
        setTimeout(() => {
          const logItem = document.createElement('div');
          logItem.className = 'log-item';
          logItem.textContent = `> ${msg}`;
          logs.appendChild(logItem);

          gsap.fromTo(logItem, 
            { opacity: 0, x: -10 }, 
            { opacity: 1, x: 0, duration: 0.30, ease: 'power2.out' }
          );
        }, idx * 280);
      });

      // 4. Show countdown (snappier transition intervals)
      const countdownStart = logMessages.length * 280 + 200; // ~1320ms
      const countValues = ["3", "2", "1", "LAUNCH"];

      countValues.forEach((val, idx) => {
        setTimeout(() => {
          countdown.textContent = val;
          gsap.fromTo(countdown, 
            { scale: 0.5, opacity: 0, filter: 'blur(5px)' }, 
            { scale: 1.0, opacity: 1, filter: 'blur(0px)', duration: 0.40, ease: 'back.out(2)' }
          );

          // Trigger launch sequences on "LAUNCH"
          if (val === "LAUNCH") {
            setTimeout(() => {
              triggerLaunch(earthGroup);
            }, 500);
          }
        }, countdownStart + idx * 600); // 600ms count tick
      });
    }
  });
}

function triggerLaunch(earthGroup) {
  // 5. Camera flies slowly toward Earth
  launchMissionCamera();

  // 6. Hero title and status overlay fade out
  gsap.to(['#hero-heading', '#hero-subtitle', '#mission-status-overlay', '#hero-particles'], {
    opacity:  0,
    y:        -30,
    duration: 1.5,
    ease:     'power3.inOut',
    onComplete: () => {
      const hero = document.getElementById('hero');
      if (hero) hero.style.display = 'none'; // hide hero section completely
    }
  });

  // 7. Navbar smoothly fades into view
  gsap.to('#navbar', {
    y:        0,
    opacity:  1,
    duration: 1.2,
    ease:     'power2.out',
  });

  // 8. Scroll indicator appears
  const scrollText = document.getElementById('scroll-indicator-text');
  if (scrollText) {
    scrollText.textContent = "Scroll to Navigate the Cosmos";
  }

  gsap.fromTo('.scroll-indicator', 
    { opacity: 0, y: 20 },
    { opacity: 1, y: 0, duration: 1.0, ease: 'power2.out', delay: 0.6 }
  );

  // 9. Enable scroll journey (unlock body scroll)
  document.body.classList.remove('body-locked');
}

// ── Master Timeline ───────────────────────────────────────────

/**
 * Builds and plays the hero entrance timeline.
 *
 * @param {THREE.Group}          earthGroup    - Earth root group (scale animate)
 * @param {THREE.ShaderMaterial} atmosphereMat - For pulsing uIntensity
 */
export function initHeroAnimations(earthGroup, atmosphereMat) {

  // ── Pre-split text ────────────────────────────────
  const chars = splitTextIntoChars('#hero-heading');

  // ── Spawn particles ───────────────────────────────
  spawnTextParticles('hero-particles');

  // ── Set initial states ────────────────────────────────
  // Navbar is completely hidden and moved up
  gsap.set('#navbar',           { y: -80, opacity: 0 });

  // chars start invisible and 80px below their final position
  gsap.set(chars,               { opacity: 0, y: 80 });

  gsap.set('#hero-subtitle',    { opacity: 0, y: 30 });
  gsap.set('#mission-briefing-panel', { opacity: 0, y: 30 });
  gsap.set('#hero-cta',         { opacity: 0, scale: 0.85 });
  gsap.set('.scroll-indicator', { opacity: 0, y: 10 });
  gsap.set('#earth-glow-overlay', { opacity: 0 });

  // Earth starts invisible (scaled to 0, rotated -60° on Y)
  if (earthGroup) {
    gsap.set(earthGroup.scale,    { x: 0,    y: 0,    z: 0 });
    gsap.set(earthGroup.rotation, { y: -1.0, x: 0.12 });
  }

  // ── Master Timeline ───────────────────────────────
  const tl = gsap.timeline({ delay: 0.4 });

  // 1. Earth scales in with a slight overshoot
  if (earthGroup) {
    tl.to(earthGroup.scale, {
      x:        1,
      y:        1,
      z:        1,
      duration: 2.2,
      ease:     'back.out(1.8)',
    });

    // 1b. Earth rotation settles
    tl.to(earthGroup.rotation, {
      y:        0,
      x:        0,
      duration: 2.0,
      ease:     'power3.out',
    }, '<');
  }

  // 2. Glow behind Earth
  tl.to('#earth-glow-overlay', {
    opacity:  1,
    duration: 1.5,
    ease:     'power2.out',
  }, '-=1.8');

  // 3. Make heading container visible and animate chars
  tl.set('#hero-heading', { opacity: 1 }, '-=1.1');

  tl.to(chars, {
    opacity:  1,
    y:        0,
    duration: 0.75,
    ease:     'power3.out',
    stagger: {
      amount: 0.55,
      from:   'start',
    },
  }, '<');

  // 4. Subtitle fades up
  tl.to('#hero-subtitle', {
    opacity:  1,
    y:        0,
    duration: 0.9,
    ease:     'power2.out',
  }, '-=0.35');

  // 5. Briefing panel fades in
  tl.to('#mission-briefing-panel', {
    opacity:  1,
    y:        0,
    duration: 0.9,
    ease:     'power2.out',
  }, '-=0.35');

  // 6. Hologram button elastic entrance
  tl.to('#hero-cta', {
    opacity:  1,
    scale:    1,
    duration: 0.9,
    ease:     'elastic.out(1, 0.6)',
  }, '-=0.5');

  // ── Infinite Earth float ──────────────────────────
  if (earthGroup) {
    gsap.to(earthGroup.position, {
      y:        0.14,
      duration: 4.2,
      ease:     'sine.inOut',
      yoyo:     true,
      repeat:   -1,
      delay:    1.8,
    });
  }

  // ── Atmosphere pulse ──────────────────────────────
  if (atmosphereMat) {
    gsap.to(atmosphereMat.uniforms.uIntensity, {
      value:    0.48,
      duration: 2.8,
      ease:     'sine.inOut',
      yoyo:     true,
      repeat:   -1,
    });
  }

  // ── Magnetic Button ───────────────────────────────
  const btn = document.getElementById('btn-accept-mission');
  if (btn) {
    initMagneticButton(btn);
    btn.addEventListener('click', () => {
      startLaunchSequence(earthGroup);
    });
  }

  return tl;
}

