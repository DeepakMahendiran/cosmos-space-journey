/**
 * orbit-exit.js — Phase 1 scroll transition
 * ─────────────────────────────────────────────────────
 * Gentle departure from Earth orbit when the user begins scrolling.
 * No warp, nebula, or journey scenes — only a cinematic hint that
 * deeper space awaits.
 *
 * GSAP ScrollTrigger scrubs a paused timeline; updateOrbitExit()
 * applies proxy values to the camera and Earth each frame.
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setParallaxScale, setOrbitCameraZ } from '../camera.js';

gsap.registerPlugin(ScrollTrigger);

const ORBIT = {
  camZ:      5,
  earthX:    3.4,
  earthZ:    0,
  parallax:  1,
  heroFade:  1,
};

let _camera  = null;
let _earth   = null;
let _baseX   = 3.4;
let _baseZ   = 0;
let _ready   = false;

export function initOrbitExit({ camera, earth }) {
  _camera = camera;
  _earth  = earth;

  if (!_earth?.earthGroup) return;

  _baseX = _earth.earthGroup.position.x;
  _baseZ = _earth.earthGroup.position.z;
  ORBIT.earthX = _baseX;
  ORBIT.earthZ = _baseZ;

  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });

  // Slow drift — Earth recedes, camera eases forward
  tl.to(ORBIT, {
    camZ:     3.4,
    earthX:   _baseX + 1.6,
    earthZ:   -2.8,
    parallax: 0.72,
    heroFade: 0.55,
    duration: 0.55,
    ease:     'power1.inOut',
  }, 0);

  // Gradual acceleration — journey is about to begin
  tl.to(ORBIT, {
    camZ:     1.6,
    earthX:   _baseX + 4.2,
    earthZ:   -6.5,
    parallax: 0.42,
    heroFade: 0.15,
    duration: 0.45,
    ease:     'power1.in',
  }, 0.55);

  ScrollTrigger.create({
    trigger:   document.documentElement,
    start:     'top top',
    end:       () => `+=${Math.round(window.innerHeight * 1.15)}`,
    scrub:     2.4,
    animation: tl,
  });

  ScrollTrigger.refresh();
  setOrbitCameraZ(ORBIT.camZ);
  _ready = true;
}

export function updateOrbitExit() {
  if (!_ready || !_camera || !_earth?.earthGroup) return;

  setOrbitCameraZ(ORBIT.camZ);
  setParallaxScale(ORBIT.parallax);

  _earth.earthGroup.position.x = ORBIT.earthX;
  _earth.earthGroup.position.z = ORBIT.earthZ;

  const overlay = document.getElementById('overlay');
  if (overlay) overlay.style.opacity = ORBIT.heroFade.toFixed(3);
}
