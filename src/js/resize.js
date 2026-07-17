/**
 * resize.js
 * ─────────────────────────────────────────────────────
 * Handles viewport resize events.
 *
 * Responsibilities:
 *   - Update renderer size on window resize
 *   - Update camera aspect ratio
 *   - Debounce resize events to avoid thrashing
 *   - Update pixel ratio (user may move window between displays)
 * ─────────────────────────────────────────────────────
 */

import * as THREE from 'three';

// Debounce delay in milliseconds
const DEBOUNCE_MS = 150;

/**
 * Registers a debounced resize handler that keeps the renderer
 * and camera synchronized with the current viewport dimensions.
 *
 * @param {THREE.WebGLRenderer}     renderer
 * @param {THREE.PerspectiveCamera} camera
 */
export function initResizeHandler(renderer, camera) {
  let resizeTimer = null;

  function onResize() {
    clearTimeout(resizeTimer);

    resizeTimer = setTimeout(() => {
      const width  = window.innerWidth;
      const height = window.innerHeight;

      // ── Camera ──────────────────────────────────────────
      camera.aspect = width / height;
      camera.updateProjectionMatrix();

      // ── Renderer ─────────────────────────────────────────
      renderer.setSize(width, height);

      // Re-evaluate pixel ratio (user may have moved to another screen)
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    }, DEBOUNCE_MS);
  }

  window.addEventListener('resize', onResize);

  // Return a cleanup function for future SPA teardown
  return function cleanup() {
    window.removeEventListener('resize', onResize);
    clearTimeout(resizeTimer);
  };
}
