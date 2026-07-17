/**
 * input.js
 * ─────────────────────────────────────────────────────
 * Centralised input state module.
 *
 * Exposes a single shared `mouse` object so every module
 * (camera, earth) reads the same normalized coordinates
 * without registering duplicate event listeners.
 *
 * x: -1 (left edge)  →  +1 (right edge)
 * y: -1 (top edge)   →  +1 (bottom edge)
 * ─────────────────────────────────────────────────────
 */

export const mouse = { x: 0, y: 0 };

/** Smoothed pointer with inertia — read by camera.js */
export const smoothMouse = { x: 0, y: 0 };

const _velocity = { x: 0, y: 0 };

const SMOOTH_STRENGTH = 0.045;
const INERTIA_DAMPING = 0.88;

/**
 * Frame-rate independent pointer smoothing with inertia.
 * Call once per frame from the animation loop.
 *
 * @param {number} delta - Seconds since last frame
 */
export function updateSmoothedInput(delta) {
  const dt = Math.min(delta, 0.05);
  const pull = 1 - Math.pow(1 - SMOOTH_STRENGTH, dt * 60);

  _velocity.x += (mouse.x - smoothMouse.x) * pull;
  _velocity.y += (mouse.y - smoothMouse.y) * pull;

  smoothMouse.x += _velocity.x;
  smoothMouse.y += _velocity.y;

  const damping = Math.pow(INERTIA_DAMPING, dt * 60);
  _velocity.x *= damping;
  _velocity.y *= damping;
}

/**
 * Registers all pointer / touch listeners.
 * Call once from main.js before starting the loop.
 */
export function initInput() {
  // ── Mouse ─────────────────────────────────────────
  window.addEventListener('mousemove', (e) => {
    mouse.x =  (e.clientX / window.innerWidth)  * 2 - 1;
    mouse.y =  (e.clientY / window.innerHeight) * 2 - 1;
  });

  // Reset when the cursor leaves the viewport
  window.addEventListener('mouseleave', () => {
    mouse.x = 0;
    mouse.y = 0;
    // smoothMouse drifts back via inertia — no hard snap
  });

  // ── Touch (passive — no janky scroll blocking) ─────
  window.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    mouse.x =  (t.clientX / window.innerWidth)  * 2 - 1;
    mouse.y =  (t.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  window.addEventListener('touchend', () => {
    // Let camera lerp drift mouse back to 0,0 naturally
  });
}
