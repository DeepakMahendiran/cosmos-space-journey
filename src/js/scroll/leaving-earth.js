/**
 * leaving-earth.js — Phase 2: Leaving Earth
 * ─────────────────────────────────────────────────────
 * Smooth departure from orbit. Camera reaches z ≈ -12.
 * Earth recedes via position + scale; rotation stays with earth.js.
 * Navbar switches at camera Z threshold, not scroll percentage.
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setParallaxScale, setOrbitCameraZ } from '../camera.js';
import { setActiveNavItem } from '../navbar.js';

gsap.registerPlugin(ScrollTrigger);

/** Camera Z at which navbar transitions to Warp Corridor. */
export const NAV_TRANSITION_Z = -2.0;

/** Phase 2 terminal camera Z — handoff to Phase 3. */
export const PHASE2_END_CAM_Z = -12;

const LEAVE = {
  camZ:           5,
  earthX:         3.4,
  earthY:         0,
  earthZ:         0,
  earthScale:     1,
  atmoIntensity:  0.55,
  haloIntensity:  0.10,
  earthEmissive:  0.14,
  fogDensity:     0.00008,
  fogR:           0.0196,
  fogG:           0.0314,
  fogB:           0.0863,
  starNearSpeed:  1,
  starFarSpeed:   1,
  starDensity:    1,
  parallax:       1,
  heroFade:       1,
  earthGlow:      1,
};

let _camera       = null;
let _earth        = null;
let _fog          = null;
let _starLayers   = [];
let _atmoMat      = null;
let _haloMat      = null;
let _earthMat     = null;
let _baseX        = 3.4;
let _ready        = false;
let _leaveActive  = false;
let _navSwitched  = false;
let _inertiaCamZ  = 5;

function findEarthMaterials(earthGroup) {
  let atmo = null;
  let halo = null;
  let surface = null;

  earthGroup.traverse((child) => {
    if (!child.isMesh) return;
    if (child.material?.uniforms?.uIntensity) {
      if (child.material.uniforms.uPower.value > 3) atmo = child.material;
      else halo = child.material;
    }
    if (child.material?.emissive && child.material?.map) surface = child.material;
  });

  return { atmo, halo, surface };
}

function syncHandoffFromScene() {
  if (!_camera || !_earth?.earthGroup) return;

  const g = _earth.earthGroup;
  _baseX = g.position.x;
  _inertiaCamZ = _camera.position.z;

  gsap.set(LEAVE, {
    camZ:          _camera.position.z,
    earthX:        g.position.x,
    earthY:        g.position.y,
    earthZ:        g.position.z,
    earthScale:    g.scale.x,
    atmoIntensity: _atmoMat?.uniforms.uIntensity.value ?? 0.55,
    haloIntensity: _haloMat?.uniforms.uIntensity.value ?? 0.10,
    earthEmissive: _earthMat?.emissiveIntensity ?? 0.14,
    parallax:      0.42,
    heroFade:      parseFloat(document.getElementById('overlay')?.style.opacity || '1'),
    earthGlow:     parseFloat(document.getElementById('earth-glow-overlay')?.style.opacity || '1'),
  });
}

function buildTimeline() {
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });

  tl.to(LEAVE, {
    camZ:     PHASE2_END_CAM_Z,
    duration: 0.55,
    ease:     'power1.inOut',
  }, 0);

  tl.to(LEAVE, {
    earthX:     () => _baseX + 7.5,
    earthY:     -0.8,
    earthZ:     -11,
    earthScale: 0.42,
    duration:   0.55,
    ease:       'power1.inOut',
  }, 0);

  tl.to(LEAVE, {
    atmoIntensity: 0.06,
    haloIntensity: 0.015,
    earthGlow:     0,
    earthEmissive: 0.035,
    duration:      0.5,
    ease:          'power2.out',
  }, 0.06);

  tl.to(LEAVE, {
    fogDensity: 0.00019,
    fogR:       0.006,
    fogG:       0.008,
    fogB:       0.022,
    duration:   0.55,
    ease:       'power1.in',
  }, 0.1);

  tl.to(LEAVE, {
    starNearSpeed: 2.4,
    starFarSpeed:  1.4,
    starDensity:   1.22,
    duration:      0.5,
    ease:          'power1.in',
  }, 0.12);

  tl.to(LEAVE, {
    parallax: 0.1,
    duration: 0.45,
    ease:     'power2.out',
  }, 0.15);

  tl.to(LEAVE, {
    heroFade: 0,
    duration: 0.28,
    ease:     'power1.out',
  }, 0.04);

  return tl;
}

export function initLeavingEarth({ camera, earth, scene }) {
  _camera = camera;
  _earth  = earth;
  _fog    = scene.fog ?? null;

  if (!_earth?.earthGroup) return;

  const mats = findEarthMaterials(_earth.earthGroup);
  _atmoMat  = mats.atmo;
  _haloMat  = mats.halo;
  _earthMat = mats.surface;

  _starLayers = [0, 1, 2, 3]
    .map(i => scene.getObjectByName(`StarLayer_${i}`))
    .filter(Boolean);

  if (!document.getElementById('scroll-journey')) return;

  const tl = buildTimeline();

  ScrollTrigger.create({
    id:        'phase2-leaving',
    trigger:   '#scroll-journey',
    start:     'top top',
    end:       '56% top',
    scrub:     3.4,
    animation: tl,
    onToggle(self) {
      _leaveActive = self.isActive;
      if (self.isActive) syncHandoffFromScene();
    },
  });

  ScrollTrigger.refresh();
  _ready = true;
}

export function updateLeavingEarth(elapsed, delta) {
  if (!_ready || !_leaveActive || !_camera || !_earth?.earthGroup) return;

  // Subtle scroll inertia — camera eases toward scrubbed target
  _inertiaCamZ += (LEAVE.camZ - _inertiaCamZ) * Math.min(1, delta * 2.8);
  setOrbitCameraZ(_inertiaCamZ);
  setParallaxScale(LEAVE.parallax);

  // Navbar: threshold on camera Z, not scroll percentage
  if (!_navSwitched && _inertiaCamZ <= NAV_TRANSITION_Z) {
    _navSwitched = true;
    setActiveNavItem('warp-corridor');
  } else if (_navSwitched && _inertiaCamZ > NAV_TRANSITION_Z) {
    _navSwitched = false;
    setActiveNavItem('earth-orbit');
  }

  const g = _earth.earthGroup;
  g.position.set(LEAVE.earthX, LEAVE.earthY, LEAVE.earthZ);
  g.scale.setScalar(LEAVE.earthScale);
  // Rotation intentionally untouched — earth.js keeps natural spin

  if (_atmoMat) _atmoMat.uniforms.uIntensity.value = LEAVE.atmoIntensity;
  if (_haloMat) _haloMat.uniforms.uIntensity.value = LEAVE.haloIntensity;
  if (_earthMat) _earthMat.emissiveIntensity = LEAVE.earthEmissive;

  if (_fog) {
    _fog.density = LEAVE.fogDensity;
    _fog.color.setRGB(LEAVE.fogR, LEAVE.fogG, LEAVE.fogB);
  }

  _starLayers.forEach((layer, idx) => {
    const mult  = idx >= 2 ? LEAVE.starNearSpeed : LEAVE.starFarSpeed;
    const extra = (mult - 1) * delta * 0.09;
    layer.rotation.y += extra;
    layer.rotation.x += extra * 0.3;
    layer.position.z += extra * 2.0;
    if (layer.position.z > 6) layer.position.z -= 12;
    layer.scale.setScalar(LEAVE.starDensity);
  });

  const overlay = document.getElementById('overlay');
  if (overlay) overlay.style.opacity = LEAVE.heroFade.toFixed(3);

  const glow = document.getElementById('earth-glow-overlay');
  if (glow) glow.style.opacity = LEAVE.earthGlow.toFixed(3);
}

/** Phase 3 reads terminal Phase 2 state for seamless handoff. */
export function getPhase2EndState() {
  return {
    camZ:          PHASE2_END_CAM_Z,
    earthX:        _baseX + 7.5,
    earthY:        -0.8,
    earthZ:        -11,
    earthScale:    0.42,
    atmoIntensity: 0.06,
    haloIntensity: 0.015,
    earthEmissive: 0.035,
    parallax:      0.1,
  };
}
