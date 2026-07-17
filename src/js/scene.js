/**
 * scene.js
 * ─────────────────────────────────────────────────────
 * Creates and exports the Three.js Scene singleton.
 *
 * Responsibilities:
 *   - Instantiate THREE.Scene
 *   - Set scene background color
 *   - Add depth fog for atmospheric depth
 * ─────────────────────────────────────────────────────
 */

import * as THREE from 'three';

/**
 * Creates the main Three.js scene with a dark space
 * background and exponential fog for depth cueing.
 *
 * @returns {THREE.Scene} Configured scene instance
 */
export function createScene() {
  const scene = new THREE.Scene();

  // Do NOT set scene.background — the renderer uses alpha:true,
  // so the CSS radial gradient on #canvas-container shows through.
  // This gives us the free nebula-haze depth effect without any
  // extra Three.js geometry.

  /**
   * Very subtle exponential fog — distant stars fade softly.
   * Color matches the deep-space CSS background (#050816).
   */
  scene.fog = new THREE.FogExp2(0x020308, 0.00008);

  return scene;
}
