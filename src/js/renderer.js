/**
 * renderer.js
 * ─────────────────────────────────────────────────────
 * Creates and configures the WebGL Renderer.
 *
 * Responsibilities:
 *   - Instantiate THREE.WebGLRenderer with production settings
 *   - Mount canvas to the DOM
 *   - Configure tone mapping, encoding, shadows
 *   - Handle pixel ratio for high-DPI displays
 * ─────────────────────────────────────────────────────
 */

import * as THREE from 'three';

/**
 * Creates a fully configured WebGL renderer and appends
 * its canvas to the given container element.
 *
 * @param {HTMLElement} container - DOM element to mount the canvas into
 * @returns {THREE.WebGLRenderer}
 */
export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({
    antialias:       true,  // Smooth edges on geometry
    alpha:           true,  // Transparent canvas background (CSS handles bg)
    powerPreference: 'high-performance', // Request discrete GPU if available
    stencil:         false, // Not needed yet — saves memory
    depth:           true,
  });

  // ── Resolution & High-DPI ─────────────────────────────────
  // Cap at 2x to balance quality vs. fill-rate on high-DPI screens
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  // ── Tone Mapping ──────────────────────────────────────────
  // ACESFilmic gives a cinematic look — rich darks, bright highlights
  renderer.toneMapping       = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  // ── Color Space ───────────────────────────────────────────
  // sRGB output ensures colors look correct on displays
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // ── Shadows ───────────────────────────────────────────────
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type    = THREE.PCFSoftShadowMap; // Soft edges

  // ── Mount to DOM ──────────────────────────────────────────
  renderer.domElement.setAttribute('id', 'cosmos-canvas');
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  return renderer;
}
