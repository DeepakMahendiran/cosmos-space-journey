/**
 * animation.js
 * ─────────────────────────────────────────────────────
 * The main animation loop (render loop).
 *
 * Responsibilities:
 *   - Drive requestAnimationFrame loop
 *   - Track elapsed time and delta time
 *   - Call all registered updaters in order
 *   - Render scene each frame
 *   - Allow external modules to register/unregister updaters
 * ─────────────────────────────────────────────────────
 */

import * as THREE from 'three';

// Internal loop state
let _rafId     = null;
let _isRunning = false;

// Registered per-frame updater callbacks
// Each item: { id: string, fn: (elapsedTime, delta) => void }
const _updaters = [];

/**
 * Registers a named updater function to be called every frame.
 *
 * @param {string}   id  - Unique identifier (for removal)
 * @param {Function} fn  - Callback receiving (elapsedTime, delta)
 */
export function registerUpdater(id, fn) {
  // Prevent duplicate registration
  if (_updaters.find(u => u.id === id)) {
    console.warn(`[animation] Updater "${id}" is already registered.`);
    return;
  }
  _updaters.push({ id, fn });
}

/**
 * Removes a previously registered updater by ID.
 *
 * @param {string} id
 */
export function unregisterUpdater(id) {
  const index = _updaters.findIndex(u => u.id === id);
  if (index !== -1) _updaters.splice(index, 1);
}

/**
 * Starts the animation loop.
 *
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene}         scene
 * @param {THREE.Camera}        camera
 */
let _loopRefs = null;

export function startLoop(renderer, scene, camera) {
  // Store references for visibility-driven restart
  _loopRefs = { renderer, scene, camera };
  _startTick(renderer, scene, camera);
}

function _startTick(renderer, scene, camera) {
  if (_isRunning) return;
  _isRunning = true;

  const clock = new THREE.Clock();

  function tick() {
    _rafId = requestAnimationFrame(tick);

    const delta       = clock.getDelta();
    const elapsedTime = clock.getElapsedTime();

    for (let i = 0; i < _updaters.length; i++) {
      _updaters[i].fn(elapsedTime, delta);
    }

    renderer.render(scene, camera);
  }

  tick();
}

/**
 * Stops the animation loop.
 * Called on tab hide or cleanup.
 */
export function stopLoop() {
  if (_rafId !== null) {
    cancelAnimationFrame(_rafId);
    _rafId = null;
  }
  _isRunning = false;
}

/**
 * Pause/resume on tab visibility.
 * Saves GPU when user is on another tab.
 */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopLoop();
  } else if (_loopRefs) {
    _startTick(_loopRefs.renderer, _loopRefs.scene, _loopRefs.camera);
  }
});
