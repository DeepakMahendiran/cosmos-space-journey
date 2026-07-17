/**
 * warp-corridor.js — Phase 3: Warp Corridor (foundation)
 * ─────────────────────────────────────────────────────
 * Begins after Phase 2 ends (camera z ≈ -12).
 * Smooth acceleration → peak streak tunnel → natural deceleration.
 * Reuses warpStreaks.js for star-trail motion blur. No nebula/asteroids.
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setParallaxScale, setOrbitCameraZ } from '../camera.js';
import { createWarpStreaks } from '../scenes/warpStreaks.js';
import { getPhase2EndState, PHASE2_END_CAM_Z } from './leaving-earth.js';

gsap.registerPlugin(ScrollTrigger);

const WARP = {
  camZ:          PHASE2_END_CAM_Z,
  warpStrength:  0,
  earthX:        7.6,
  earthY:        -0.8,
  earthZ:        -11,
  earthScale:    0.42,
  atmoIntensity: 0.06,
  haloIntensity: 0.015,
  earthEmissive: 0.035,
  starBoost:     1,
  fov:           60,
  parallax:      0.1,
  overlayOp:     0,
};

let _camera      = null;
let _earth       = null;
let _warp        = null;
let _starLayers  = [];
let _atmoMat     = null;
let _haloMat     = null;
let _earthMat    = null;
let _ready       = false;
let _warpActive  = false;
let _inertiaCamZ = PHASE2_END_CAM_Z;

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

function syncHandoffFromPhase2() {
  const end = getPhase2EndState();
  _inertiaCamZ = _camera?.position.z ?? end.camZ;

  gsap.set(WARP, {
    camZ:          end.camZ,
    earthX:        end.earthX,
    earthY:        end.earthY,
    earthZ:        end.earthZ,
    earthScale:    end.earthScale,
    atmoIntensity: end.atmoIntensity,
    haloIntensity: end.haloIntensity,
    earthEmissive: end.earthEmissive,
    parallax:      end.parallax,
    warpStrength:  0,
    starBoost:     1,
    fov:           60,
    overlayOp:     0,
  });
}

function buildTimeline() {
  const end = getPhase2EndState();
  const tl  = gsap.timeline({ paused: true, defaults: { ease: 'none' } });

  // ── Acceleration into warp ────────────────────────────
  tl.to(WARP, {
    camZ:         -28,
    warpStrength: 0.82,
    fov:          74,
    starBoost:    2.6,
    overlayOp:    0.22,
    duration:     0.32,
    ease:         'power2.in',
  }, 0);

  tl.to(WARP, {
    earthX:        end.earthX + 3,
    earthZ:        -18,
    earthScale:    0.12,
    atmoIntensity: 0.02,
    haloIntensity: 0.005,
    earthEmissive: 0.012,
    parallax:      0.04,
    duration:      0.32,
    ease:          'power2.in',
  }, 0);

  // ── Peak tunnel ───────────────────────────────────────
  tl.to(WARP, {
    camZ:         -34,
    warpStrength: 1,
    fov:          78,
    starBoost:    3.4,
    overlayOp:    0.28,
    duration:     0.28,
    ease:         'none',
  }, 0.32);

  // ── Natural deceleration — prepare next destination ───
  tl.to(WARP, {
    camZ:         -26,
    warpStrength: 0.18,
    fov:          64,
    starBoost:    1.35,
    overlayOp:    0.04,
    duration:     0.4,
    ease:         'power3.out',
  }, 0.6);

  tl.to(WARP, {
    earthScale:    0.06,
    atmoIntensity: 0.008,
    earthEmissive: 0.006,
    parallax:      0.06,
    duration:      0.4,
    ease:          'power2.out',
  }, 0.6);

  return tl;
}

export function initWarpCorridor({ camera, earth, scene }) {
  _camera = camera;
  _earth  = earth;

  if (!_earth?.earthGroup) return;

  const mats = findEarthMaterials(_earth.earthGroup);
  _atmoMat  = mats.atmo;
  _haloMat  = mats.halo;
  _earthMat = mats.surface;

  _warp = createWarpStreaks(scene);

  _starLayers = [0, 1, 2, 3]
    .map(i => scene.getObjectByName(`StarLayer_${i}`))
    .filter(Boolean);

  if (!document.getElementById('scroll-journey')) return;

  syncHandoffFromPhase2();
  const tl = buildTimeline();

  ScrollTrigger.create({
    id:        'phase3-warp',
    trigger:   '#scroll-journey',
    start:     '56% top',
    end:       'bottom bottom',
    scrub:     2.6,
    animation: tl,
    onToggle(self) {
      _warpActive = self.isActive;
      if (self.isActive) syncHandoffFromPhase2();
    },
  });

  ScrollTrigger.refresh();
  _ready = true;
}

export function updateWarpCorridor(elapsed, delta) {
  if (!_ready || !_warpActive || !_camera || !_earth?.earthGroup) return;

  _inertiaCamZ += (WARP.camZ - _inertiaCamZ) * Math.min(1, delta * 3.4);
  setOrbitCameraZ(_inertiaCamZ);
  setParallaxScale(WARP.parallax);

  if (_camera.fov !== WARP.fov) {
    _camera.fov = WARP.fov;
    _camera.updateProjectionMatrix();
  }

  const g = _earth.earthGroup;
  g.position.set(WARP.earthX, WARP.earthY, WARP.earthZ);
  g.scale.setScalar(WARP.earthScale);

  if (_atmoMat) _atmoMat.uniforms.uIntensity.value = WARP.atmoIntensity;
  if (_haloMat) _haloMat.uniforms.uIntensity.value = WARP.haloIntensity;
  if (_earthMat) _earthMat.emissiveIntensity = WARP.earthEmissive;

  _warp.update(WARP.warpStrength);

  // Star trail illusion — nearby layers rush faster during warp
  _starLayers.forEach((layer, idx) => {
    const near  = idx >= 2;
    const mult  = near ? WARP.starBoost : WARP.starBoost * 0.45;
    const extra = (mult - 1) * delta * 0.14;
    layer.rotation.y += extra;
    layer.position.z -= extra * 3.2;
    if (layer.position.z < -14) layer.position.z += 28;
  });

  const overlay = document.getElementById('warp-overlay');
  if (overlay) overlay.style.opacity = WARP.overlayOp.toFixed(3);
}
