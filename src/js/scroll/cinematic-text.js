import gsap from 'gsap';

/**
 * cinematic-text.js
 * ─────────────────────────────────────────────────────
 * Scroll-driven floating story text overlay.
 *
 * Each "beat" is a scroll progress window [fadeIn, peakIn, peakOut, fadeOut].
 * The active beat's element has its opacity set directly — no GSAP tweens
 * so the text stays perfectly in sync with the scroll position even when
 * the user scrubs forward and backward.
 * 
 * The container physically moves using data-driven positioning with a 
 * smooth GSAP fade-and-settle effect whenever the active beat changes.
 */

// Beat definitions — progress values are [0,1] of the scroll-journey range.
const BEATS = [
  { id: 'cin-t1', pos: { x: '10vw', y: '30vh' },  r: [0.04, 0.08, 0.14, 0.18] }, // Earth Orbit (Left Center)
  { id: 'cin-t2', pos: { x: '10vw', y: '15vh' },  r: [0.14, 0.18, 0.22, 0.26] }, // Leaving Earth (Upper Left)
  { id: 'cin-t3', pos: { x: '35vw', y: '55vh' }, r: [0.26, 0.30, 0.34, 0.40] }, // Engine Charging (Bottom Center)
  { id: 'cin-t4', pos: { x: '10vw', y: '55vh' },  r: [0.40, 0.45, 0.52, 0.58] }, // Warp Corridor (Lower Left)
  { id: 'cin-t5', pos: { x: '60vw', y: '15vh' }, r: [0.58, 0.62, 0.66, 0.70] }, // Warp Exit (Upper Right)
  { id: 'cin-t6', pos: { x: '60vw', y: '30vh' }, r: [0.70, 0.74, 0.78, 0.82] }, // Nebula (Right Center)
  { id: 'cin-t7', pos: { x: '10vw', y: '15vh' },  r: [0.82, 0.85, 0.88, 0.92] }, // Asteroid Belt (Upper Left)
  { id: 'cin-t8', pos: { x: '60vw', y: '55vh' }, r: [0.92, 0.94, 0.968, 0.975] }, // Deep Space (Lower Right)
  { id: 'cin-t9', pos: { x: '10vw', y: '55vh' },  r: [0.975, 0.982, 0.992, 0.998] }, // Event Horizon (Lower Left)
];

let _els = [];
let _container = null;
let _activeBeatIndex = -1;

/** Call once after DOM is ready. */
export function initCinematicText() {
  _els = BEATS.map(b => document.getElementById(b.id));
  _container = document.getElementById('cinematic-text-layer');
  
  // Set initial position instantly
  if (_container) {
    gsap.set(_container, { x: BEATS[0].pos.x, y: BEATS[0].pos.y });
  }
}

/**
 * Drive text visibility purely from scroll progress.
 * @param {number} progress - 0 to 1 from ScrollTrigger
 */
export function updateCinematicText(progress) {
  let highestOpacity = 0;
  let highestIndex = -1;

  BEATS.forEach(({ r }, i) => {
    const el = _els[i];
    if (!el) return;

    const [fi, ps, pe, fo] = r;
    let op = 0;

    if (progress > fi && progress < fo) {
      if      (progress <= ps) op = (progress - fi) / (ps - fi);
      else if (progress >= pe) op = 1 - (progress - pe) / (fo - pe);
      else                     op = 1;
    }

    const opacity = Math.max(0, Math.min(1, op));
    el.style.opacity = opacity;

    // Track which beat is most visible to drive position
    if (opacity > highestOpacity) {
      highestOpacity = opacity;
      highestIndex = i;
    }

    // Set CSS custom property for scroll-linked slide-up animation inside the card
    const yOffset = (1 - opacity) * 35;
    el.style.setProperty('--y-offset', `${yOffset}px`);
  });

  // Handle data-driven position change with subtle fade-and-settle effect
  if (highestIndex !== -1 && highestIndex !== _activeBeatIndex && _container) {
    _activeBeatIndex = highestIndex;
    const pos = BEATS[highestIndex].pos;
    
    gsap.to(_container, {
      x: pos.x,
      y: pos.y,
      duration: 1.2,
      ease: "power3.out",
      overwrite: "auto"
    });
  }
}
