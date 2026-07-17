/**
 * camera.js  — Phase 1 Earth Orbit refinement
 * ─────────────────────────────────────────────────────
 * Spacecraft-like camera feel:
 *   • Smoothed pointer input with inertia (via input.js)
 *   • Frame-rate independent interpolation
 *   • Continuous idle float — never fully static
 *   • Orbit-exit scroll can override Z position
 */

import * as THREE from 'three';
import gsap from 'gsap';
import { smoothMouse } from './input.js';

const PARALLAX_STRENGTH = 0.12;
const FLOAT_AMPLITUDE_X   = 0.022;
const FLOAT_AMPLITUDE_Y   = 0.014;
const FLOAT_SPEED         = 0.055;
const LERP_BASE           = 0.018;

let _parallaxScale = 1.0;
let _orbitCamZ     = null;
let _scrollJourneyActive = false;

const _target  = new THREE.Vector3();
const _current = new THREE.Vector3();
const _basePos = new THREE.Vector3(0, 0, 8.0); // Start further back for briefing panel

/** Called by scroll.js / orbit-exit.js to attenuate mouse parallax. */
export function setParallaxScale(v) {
  _parallaxScale = Math.max(0, Math.min(1, v));
}

/** Orbit scroll sets absolute camera Z; null restores hero default. */
export function setOrbitCameraZ(z) {
  _orbitCamZ = z;
}

/** Tells camera.js that the master scroll.js timeline is actively controlling position. */
export function setScrollJourneyActive(active) {
  _scrollJourneyActive = active;
}

/** Slides camera forward to 5.0 when visitor accepts the mission. */
export function launchMissionCamera() {
  gsap.to(_basePos, {
    z: 5.0,
    duration: 2.2,
    ease: 'power3.inOut'
  });
}

export function createCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 2000);
  camera.position.copy(_basePos);
  return camera;
}

/**
 * @param {THREE.PerspectiveCamera} camera
 * @param {number} elapsedTime
 * @param {number} [delta=0.016]
 */
export function updateCamera(camera, elapsedTime, delta = 0.016) {
  const dt = Math.min(delta, 0.05);
  const lerpFactor = 1 - Math.pow(1 - LERP_BASE, dt * 60);

  const floatX = Math.sin(elapsedTime * FLOAT_SPEED * 0.71) * FLOAT_AMPLITUDE_X
               + Math.sin(elapsedTime * FLOAT_SPEED * 0.37) * (FLOAT_AMPLITUDE_X * 0.45);

  const floatY = Math.cos(elapsedTime * FLOAT_SPEED * 0.48) * FLOAT_AMPLITUDE_Y
               + Math.cos(elapsedTime * FLOAT_SPEED * 0.81) * (FLOAT_AMPLITUDE_Y * 0.38);

  const px = PARALLAX_STRENGTH * _parallaxScale;
  const targetX = floatX + smoothMouse.x * px;
  const targetY = floatY - smoothMouse.y * px;

  _target.set(targetX, targetY, 0);
  _current.lerp(_target, lerpFactor);

  camera.rotation.x = _current.y;
  camera.rotation.y = _current.x;

  if (!_scrollJourneyActive) {
    if (_orbitCamZ !== null) {
      camera.position.z += (_orbitCamZ - camera.position.z) * lerpFactor;
    } else {
      camera.position.z += (_basePos.z - camera.position.z) * lerpFactor;
    }
  }
}
