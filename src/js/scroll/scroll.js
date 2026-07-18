/**
 * scroll.js  — Phase 3 Master Scroll Orchestrator
 * ─────────────────────────────────────────────────────
 * Drives the entire cinematic scroll journey using GSAP ScrollTrigger.
 *
 * Architecture:
 *  • One ScrollTrigger on #scroll-journey (900vh).
 *  • One GSAP timeline (paused) drives "proxy" plain objects.
 *  • ScrollTrigger seeks the timeline via scrub → silky cinematic lag.
 *  • Per-frame RAF reads proxy values → applies to Three.js each frame.
 *
 * Scene boundaries (timeline progress 0 → 1, mapped to 900vh):
 *   S0 "Earth Orbit"     0.00 – 0.12  camera still at z=5, Earth dominant
 *   S1 "Leaving Earth"   0.12 – 0.38  Earth shrinks, drifts away
 *   S2 "Anticipation"    0.38 – 0.44  brief pullback before warp
 *   S3 "Warp Corridor"   0.44 – 0.72  acceleration → cruise → corridor
 *   S4 "Warp Exit"       0.72 – 0.85  deceleration, streaks → stars
 *   S5 "Nebula Arrival"  0.85 – 1.00  nebula reveal, drift, calm
 *
 * Navbar sync: driven by WARP.v / NEB.v scene state, NOT fixed percentages.
 *   data-nav="earth-orbit"  → WARP.v < 0.05 && NEB.v < 0.05
 *   data-nav="warp-corridor"→ WARP.v >= 0.05 (actively warping or decelerating)
 *   data-nav="nebula"       → NEB.v >= 0.15 (nebula visually dominant)
 *
 * Camera z path:  5 → 3 → -2 → -4 → -25 → -58 → -70 → -90
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import * as THREE from 'three';

import { createWarpStreaks } from '../scenes/warpStreaks.js';
import { createNebula }      from '../scenes/nebula.js';
import { createAsteroids }   from '../scenes/asteroids.js';
import { createGalaxy }      from '../scenes/galaxy.js';
import { initCinematicText, updateCinematicText, resetCinematicText } from './cinematic-text.js';
import { setParallaxScale, setScrollJourneyActive }  from '../camera.js';
import { setGravityStrength, setDriftSpeedMultiplier } from '../stars.js';
import { createBlackHoleParticles } from '../scenes/bhParticles.js';
import { triggerAudioEvent, AudioEvents } from '../audio-hooks.js';
import {
  updateHUD,
  playEndingSequence,
  resetHUD
} from './hud.js';
import { audioManager } from '../audio/index.js';


gsap.registerPlugin(ScrollTrigger);

// ── Proxy objects — GSAP animates these, RAF reads them ────────

const CAM = { z: 5, y: 0, x: 0, fov: 60 };
const WARP  = { v: 0 };
const NEB   = { v: 0 };
const AST   = { v: 0 };
const GAL   = { v: 0 };
const FOG   = { r: 0.0196, g: 0.0314, b: 0.0863 }; // #050816
const EARTH = { x: 3.4, y: 0, z: 0, scale: 1.0 };
const SHAKE = { v: 0 };
const PARALLAX = { v: 1.0 };

// Scene illumination proxy (smoothly driven by timeline inside Nebula)
const LIGHTS = {
  ambIntensity: 0.85,
  ambR: 0.0549, ambG: 0.0627, ambB: 0.1569, // #0e1028
  dirIntensity: 2.35,
  hemiIntensity: 0.55
};

// Background starfield rotation drift speed proxy
const STARS = { multiplier: 1.0 };


// Mystery Object (distant black hole singularity) proxy state
const UNKNOWN = {
  opacity: 0,
  scale: 0.1,
  gravity: 0,
  spinSpeed: 1.0,
  particlePull: 1.0
};

// ── Module-level refs ──────────────────────────────────────────

let _camera   = null;
let _fog      = null;
let _earth    = null;   // { earthGroup }
let _warp     = null;
let _nebula   = null;
let _asteroids = null;
let _galaxy   = null;
let _progress = 0;      // Raw scroll progress (for cinematic text)

// Three.js Lights dynamically animated on Nebula entry
let _ambientLight     = null;
let _directionalLight = null;
let _hemisphereLight  = null;

// Mystery Object Meshes and Materials (Motionless horizon, concentric differential disks)
let _bhGroup         = null; // sits at z = -220
let _bhTiltedGroup   = null; // tilted, contains horizontal rings and particle system
let _bhMesh          = null; // event horizon, directly in scene, motionless
let _glowMesh        = null; // corona glow, directly in scene, motionless
let _bhMat           = null;
let _glowMat         = null;

// Accretion Disks (Differential Layers)
let _innerDiskMesh   = null;
let _midDiskMesh     = null;
let _outerDiskMesh   = null;
let _innerDiskMat    = null;
let _midDiskMat      = null;
let _outerDiskMat    = null;
let _innerDiskTex    = null;
let _midDiskTex      = null;
let _outerDiskTex    = null;

// Lensed Einstein Rings (Camera-facing, directly in scene)
let _innerHaloMesh   = null;
let _midHaloMesh     = null;
let _outerHaloMesh   = null;

// Particle System
let _bhParticles     = null;

let _lastTime        = 0;

// ── Init ───────────────────────────────────────────────────────

export function initScrollJourney({ camera, scene, fog, earth }) {
  setScrollJourneyActive(true);
  _camera = camera;
  _fog    = fog;
  _earth  = earth;


  // ── Find and Cache Lights in Scene ──────────────────────────
  scene.traverse(child => {
    if (child.isAmbientLight) {
      _ambientLight = child;
    } else if (child.isDirectionalLight && child.castShadow) {
      _directionalLight = child; // Main directional sun
    } else if (child.isHemisphereLight) {
      _hemisphereLight = child;
    }
  });

  // ── Create the Mystery Object (Distant Black Hole Singularity Group) ──
  // Sits at z = -220. We rotate this group slowly Y to represent 3D orbital shifts.
  _bhGroup = new THREE.Group();
  _bhGroup.name = 'BlackHoleGroup';
  _bhGroup.position.set(0, 0, -220);
  scene.add(_bhGroup);

  // Tilted group container for all horizontal accretion rings & particle systems.
  _bhTiltedGroup = new THREE.Group();
  _bhTiltedGroup.name = 'BlackHoleTiltedGroup';
  _bhTiltedGroup.rotation.set(Math.PI / 2.15, Math.PI / 16, 0);
  _bhGroup.add(_bhTiltedGroup);

  // Pitch-Black Event Horizon: Added directly to the scene at z = -220.
  // It has no textures or shading, and remains motionless (no rotation) to simulate a void.
  const bhGeo = new THREE.SphereGeometry(1.7, 32, 32);
  _bhMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0
  });
  _bhMesh = new THREE.Mesh(bhGeo, _bhMat);
  _bhMesh.name = 'MysteryObjectEventHorizon';
  _bhMesh.position.set(0, 0, -220);
  scene.add(_bhMesh);

  // Ambient outer corona outline mesh: Added directly to scene to remain static.
  const glowGeo = new THREE.SphereGeometry(1.9, 32, 32);
  _glowMat = new THREE.MeshBasicMaterial({
    color: 0x8b5cf6, // Deep neon purple corona
    transparent: true,
    opacity: 0,
    side: THREE.BackSide
  });
  _glowMesh = new THREE.Mesh(glowGeo, _glowMat);
  _glowMesh.name = 'MysteryObjectGlow';
  _glowMesh.position.set(0, 0, -220);
  scene.add(_glowMesh);

  // Helper function to build high-quality gradient canvas textures
  function buildRingTexture(colorStopFn) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    colorStopFn(grad);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 16);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // 1. Inner Ring: White-hot plasma (radius 2.0 to 3.4)
  _innerDiskTex = buildRingTexture(grad => {
    grad.addColorStop(0, 'rgba(34, 211, 238, 0)');              // inner boundary fade
    grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.98)');        // white-hot core
    grad.addColorStop(0.70, 'rgba(124, 231, 255, 0.88)');        // light cyan
    grad.addColorStop(1, 'rgba(124, 231, 255, 0)');              // outer boundary fade
  });
  _innerDiskMat = new THREE.MeshBasicMaterial({
    map: _innerDiskTex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const innerDiskGeo = new THREE.RingGeometry(2.0, 3.4, 64);
  _innerDiskMesh = new THREE.Mesh(innerDiskGeo, _innerDiskMat);
  _innerDiskMesh.name = 'AccretionDiskInner';
  _innerDiskMesh.position.set(0, 0, 0);
  _bhTiltedGroup.add(_innerDiskMesh);

  // 2. Middle Ring: Bright cyan energy (radius 3.4 to 5.4)
  _midDiskTex = buildRingTexture(grad => {
    grad.addColorStop(0, 'rgba(34, 211, 238, 0)');
    grad.addColorStop(0.35, 'rgba(124, 231, 255, 0.9)');
    grad.addColorStop(0.70, 'rgba(76, 168, 255, 0.6)');
    grad.addColorStop(1, 'rgba(61, 27, 122, 0)');
  });
  _midDiskMat = new THREE.MeshBasicMaterial({
    map: _midDiskTex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const midDiskGeo = new THREE.RingGeometry(3.4, 5.4, 64);
  _midDiskMesh = new THREE.Mesh(midDiskGeo, _midDiskMat);
  _midDiskMesh.name = 'AccretionDiskMiddle';
  _midDiskMesh.position.set(0, 0, 0);
  _bhTiltedGroup.add(_midDiskMesh);

  // 3. Outer Ring: Deep blue/purple plasma (radius 5.4 to 8.5)
  _outerDiskTex = buildRingTexture(grad => {
    grad.addColorStop(0, 'rgba(76, 168, 255, 0)');
    grad.addColorStop(0.30, 'rgba(167, 139, 250, 0.65)');
    grad.addColorStop(0.70, 'rgba(61, 27, 122, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  });
  _outerDiskMat = new THREE.MeshBasicMaterial({
    map: _outerDiskTex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const outerDiskGeo = new THREE.RingGeometry(5.4, 8.5, 64);
  _outerDiskMesh = new THREE.Mesh(outerDiskGeo, _outerDiskMat);
  _outerDiskMesh.name = 'AccretionDiskOuter';
  _outerDiskMesh.position.set(0, 0, 0);
  _bhTiltedGroup.add(_outerDiskMesh);

  // Concentric vertical camera-facing lensed Einstein Ring halos
  // Positioned at z = -220 directly in scene (no tilt) to simulate lensed envelope.
  _innerHaloMesh = new THREE.Mesh(innerDiskGeo, _innerDiskMat);
  _innerHaloMesh.name = 'EinsteinRingInner';
  _innerHaloMesh.position.set(0, 0, -220);
  scene.add(_innerHaloMesh);

  _midHaloMesh = new THREE.Mesh(midDiskGeo, _midDiskMat);
  _midHaloMesh.name = 'EinsteinRingMiddle';
  _midHaloMesh.position.set(0, 0, -220);
  scene.add(_midHaloMesh);

  _outerHaloMesh = new THREE.Mesh(outerDiskGeo, _outerDiskMat);
  _outerHaloMesh.name = 'EinsteinRingOuter';
  _outerHaloMesh.position.set(0, 0, -220);
  scene.add(_outerHaloMesh);

  // Concentric particle system wrappers inside the tilted group
  _bhParticles = createBlackHoleParticles(_bhTiltedGroup);

  // ── Create all scene objects (all hidden until their scene) ──
  _warp      = createWarpStreaks(scene);
  _nebula    = createNebula(scene);
  _asteroids = createAsteroids(scene);
  _galaxy    = createGalaxy(scene);

  // ── Cinematic text ──────────────────────────────────────────
  initCinematicText();

  // Bail if the scroll container doesn't exist yet
  const scrollJourneyEl = document.getElementById('scroll-journey');
  if (!scrollJourneyEl) return;

  // ── Build the journey timeline ──────────────────────────────
  const tl = buildJourneyTimeline();

  // ── ScrollTrigger — drives the timeline ─────────────────────
  ScrollTrigger.create({
    trigger:   '#scroll-journey',
    start:     'top top',
    end:       'bottom bottom',
    scrub:     2.2,          // ~2.2s lag = silky cinematic feel
    animation: tl,
    onUpdate(self) {
      _progress = self.progress;
    },
  });

  // ── Navbar fades as journey starts, returns at galaxy ───────
  ScrollTrigger.create({
    trigger: '#scroll-journey',
    start:   'top+=5% top',
    end:     'top+=18% top',
    scrub:   1.5,
    onUpdate(self) {
      const navbar = document.getElementById('navbar');
      if (navbar) navbar.style.opacity = 1 - self.progress * 0.85;
    },
  });

  ScrollTrigger.refresh();

  // ── Scroll Lock & Relaunch Event Listeners ────────────────────
  window.addEventListener('cosmos:ending-started', lockScroll);
  window.addEventListener('cosmos:relaunch', handleRelaunch);
}

// ── Scroll Lock System ──────────────────────────────────────────
let _isScrollLocked = false;
function preventScroll(e) {
  if (_isScrollLocked) {
    e.preventDefault();
    e.stopPropagation();
  }
}
function preventScrollKeys(e) {
  if (_isScrollLocked) {
    const keys = ['Space', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'];
    if (keys.includes(e.code)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
}

export function lockScroll() {
  _isScrollLocked = true;
  document.body.classList.add('body-locked');
  window.addEventListener('wheel', preventScroll, { passive: false });
  window.addEventListener('touchmove', preventScroll, { passive: false });
  window.addEventListener('keydown', preventScrollKeys, { passive: false });
}

export function unlockScroll() {
  _isScrollLocked = false;
  document.body.classList.remove('body-locked');
  window.removeEventListener('wheel', preventScroll);
  window.removeEventListener('touchmove', preventScroll);
  window.removeEventListener('keydown', preventScrollKeys);
}

let _isResetting = false;

// ── Soft Reset Relaunch ─────────────────────────────────────────
function handleRelaunch() {
  const overlay = document.getElementById('blackout-overlay');
  if (!overlay) return;

  _isResetting = true;

  // Fade to black
  gsap.to(overlay, {
    opacity: 1, 
    duration: 0.8, 
    ease: 'power2.inOut',
    onComplete: () => {
      // 1. Disable all ScrollTriggers to instantly kill any running scrub tweens
      ScrollTrigger.getAll().forEach(st => st.disable());
      
      // 2. Hard reset window scroll position
      window.scrollTo(0, 0);
      _progress = 0;

      // 3. Re-enable ScrollTriggers (they instantly snap to the new 0 position without easing)
      ScrollTrigger.getAll().forEach(st => st.enable());

      // 4. Unlock scrolling for the new journey
      unlockScroll();
      
      // 5. Reset HUD & text elements
      resetHUD();
      resetCinematicText();
      
      // 6. Reset Audio Manager
      if (audioManager && audioManager.reset) {
         audioManager.reset();
      }

      // 7. Restore scroll indicator visually
      const indicator = document.getElementById('scroll-indicator');
      if (indicator) gsap.set(indicator, { opacity: 1 });

      // Wait 400ms while black to "prepare", then gracefully fade in
      setTimeout(() => {
        gsap.to(overlay, { 
          opacity: 0, 
          duration: 1.2, 
          ease: 'power2.inOut',
          onComplete: () => {
            _isResetting = false;
          }
        });
      }, 400);
    }
  });
}

// ── Per-frame update (called by animation.js) ──────────────────

export function updateScrollJourney(elapsedTime) {
  if (_isResetting) return;

  // Calculate frame delta internally
  const delta = Math.min(0.1, elapsedTime - _lastTime);
  _lastTime = elapsedTime;

  // ── HUD: fade in once journey starts ─────────────────────────
  const hud = document.getElementById('spacecraft-hud');
  if (hud) {
    const hudTarget = _progress > 0.02 && _progress < 0.994 ? 1 : 0;
    const currentOpacity = parseFloat(hud.style.opacity) || 0;
    if (Math.abs(currentOpacity - hudTarget) > 0.005) {
      hud.style.opacity = (currentOpacity + (hudTarget - currentOpacity) * 0.04).toFixed(3);
    }
  }

  // ── HUD Telemetry update every frame ─────────────────────────
  updateHUD(_progress, UNKNOWN);

  if (!_camera) return;

  // ── Camera Avoidance & Proximity Shake from Asteroids ────────
  let avoidX = 0;
  let avoidY = 0;
  let asteroidShake = 0;

  _asteroids.setOpacity(AST.v);
  if (AST.v > 0.01) {
    const res = _asteroids.update(elapsedTime, CAM.z);
    if (res) {
      avoidX = res.avoidX;
      avoidY = res.avoidY;
      asteroidShake = res.shake;
    }
  }

  // ── Camera ────────────────────────────────────────────────
  let camX = CAM.x + avoidX;
  let camY = CAM.y + avoidY;

  // Add subtle drifting motion once inside the nebula/asteroid belt
  if (_progress >= 0.70) {
    camX += Math.sin(elapsedTime * 0.23) * 0.18;
    camY += Math.cos(elapsedTime * 0.17) * 0.08;
  }

  // Combine timeline shake (e.g. at peak warp) and dynamic asteroid shake
  const totalShake = SHAKE.v + asteroidShake;
  if (totalShake > 0) {
    camX += (Math.random() - 0.5) * totalShake;
    camY += (Math.random() - 0.5) * totalShake;
  }

  _camera.position.x = camX;
  _camera.position.y = camY;
  _camera.position.z = CAM.z;

  if (_camera.fov !== CAM.fov) {
    _camera.fov = CAM.fov;
    _camera.updateProjectionMatrix();
  }

  // ── Parallax attenuation (reduces mouse sway during journey) ─
  setParallaxScale(PARALLAX.v);

  // ── Earth system drifts away & disappears in warp ─────────
  if (_earth?.earthGroup) {
    _earth.earthGroup.position.x = EARTH.x;
    _earth.earthGroup.position.y = EARTH.y;
    _earth.earthGroup.position.z = EARTH.z;

    // Scale Earth down dynamically and disable rendering once complete
    if (EARTH.scale < 0.999) {
      _earth.earthGroup.scale.setScalar(EARTH.scale);
      _earth.earthGroup.visible = EARTH.scale > 0.001;
    } else {
      _earth.earthGroup.visible = true;
      _earth.earthGroup.scale.setScalar(1.0);
    }
  }

  // ── Warp streaks ──────────────────────────────────────────
  _warp.update(WARP.v);

  // Warp CSS overlay
  const warpEl = document.getElementById('warp-overlay');
  if (warpEl) {
    const peak   = Math.sin(Math.min(1, WARP.v) * Math.PI); // 0→1→0
    warpEl.style.opacity = (peak * 0.45).toFixed(3);
  }

  // ── Nebula ────────────────────────────────────────────────
  _nebula.setOpacity(NEB.v);
  if (NEB.v > 0.01) _nebula.update(elapsedTime);

  // ── Lights ────────────────────────────────────────────────
  // Softer, more atmospheric lighting inside the nebula/asteroid belt
  if (_ambientLight) {
    _ambientLight.intensity = LIGHTS.ambIntensity;
    _ambientLight.color.setRGB(LIGHTS.ambR, LIGHTS.ambG, LIGHTS.ambB);
  }
  if (_directionalLight) {
    _directionalLight.intensity = LIGHTS.dirIntensity;
  }
  if (_hemisphereLight) {
    _hemisphereLight.intensity = LIGHTS.hemiIntensity;
  }

  // ── Fog colour ────────────────────────────────────────────
  if (_fog) _fog.color.setRGB(FOG.r, FOG.g, FOG.b);

  // ── Navbar section sync — driven by SCENE STATE (cam position, nebula & asteroid opacity) ──
  // This ensures the navbar always reflects what the user sees,
  // never jumping ahead of the actual visuals, and is fully reversible.
  {
    const isBlackHole = UNKNOWN.scale >= 0.8 && UNKNOWN.opacity >= 0.55;
    const isDeepSpace = CAM.z < -100.0 && AST.v < 0.3 && !isBlackHole;
    const isAsteroids = AST.v >= 0.3 && !isDeepSpace && !isBlackHole;
    const isNebula    = NEB.v >= 0.15 && !isAsteroids && !isDeepSpace && !isBlackHole;
    const isWarp      = CAM.z < -4.0 && !isNebula && !isAsteroids && !isDeepSpace && !isBlackHole;
    const isEarth     = CAM.z >= -4.0 && !isNebula && !isAsteroids && !isDeepSpace && !isBlackHole;

    const navItems = document.querySelectorAll('[data-nav]');
    navItems.forEach(el => {
      const section = el.getAttribute('data-nav');
      let active = false;
      if (section === 'earth-orbit')   active = isEarth;
      if (section === 'warp-corridor') active = isWarp;
      if (section === 'nebula')        active = isNebula;
      if (section === 'asteroid-belt') active = isAsteroids;
      if (section === 'deep-space')    active = isDeepSpace;
      if (section === 'black-hole')    active = isBlackHole;

      el.classList.toggle('nav-link--active',   active);
      el.classList.toggle('nav-link--disabled', !active);
      if (active) el.setAttribute('aria-current', 'page');
      else        el.removeAttribute('aria-current');
    });
  }

  // ── Multi-Layered Black Hole Rendering & Differential Rotation ───────────────────
  if (_bhGroup && _bhMesh && _glowMesh && _innerDiskMesh && _midDiskMesh && _outerDiskMesh && _innerHaloMesh && _midHaloMesh && _outerHaloMesh) {
    // 1. Scale: Scale the entire tilted group and concentric lensed halo Einstein rings
    _bhGroup.scale.setScalar(UNKNOWN.scale);
    _innerHaloMesh.scale.setScalar(UNKNOWN.scale);
    _midHaloMesh.scale.setScalar(UNKNOWN.scale);
    _outerHaloMesh.scale.setScalar(UNKNOWN.scale);

    // Position of event horizon and corona glow meshes (motionless)
    _bhMesh.scale.setScalar(UNKNOWN.scale);
    _glowMesh.scale.setScalar(UNKNOWN.scale * 1.05);

    // 2. Opacity: Set independent material opacities
    _bhMat.opacity = UNKNOWN.opacity;
    _glowMat.opacity = UNKNOWN.opacity * 0.45; // soft neon violet corona
    
    _innerDiskMat.opacity = UNKNOWN.opacity;
    _midDiskMat.opacity   = UNKNOWN.opacity;
    _outerDiskMat.opacity = UNKNOWN.opacity;

    // 3. Differential local Z rotation (inner is fastest)
    const spinFactor = UNKNOWN.spinSpeed;
    _innerDiskMesh.rotation.z = elapsedTime * 1.45 * spinFactor;
    _midDiskMesh.rotation.z   = elapsedTime * 0.72 * spinFactor;
    _outerDiskMesh.rotation.z = elapsedTime * 0.28 * spinFactor;

    // 4. Relativistic gas flow: Offset texture repeat coordinates circularly
    if (_innerDiskTex)  _innerDiskTex.offset.y  = -elapsedTime * 0.42 * spinFactor;
    if (_midDiskTex)    _midDiskTex.offset.y    = -elapsedTime * 0.22 * spinFactor;
    if (_outerDiskTex)  _outerDiskTex.offset.y  = -elapsedTime * 0.11 * spinFactor;

    // 5. Einstein Ring lensing: Rotate lensed halos in opposite direction
    _innerHaloMesh.rotation.z = -elapsedTime * 1.45 * 0.5 * spinFactor;
    _midHaloMesh.rotation.z   = -elapsedTime * 0.72 * 0.5 * spinFactor;
    _outerHaloMesh.rotation.z = -elapsedTime * 0.28 * 0.5 * spinFactor;

    // 6. 3D System rotation: Slowly tilt the Y-axis of the parent group (horizon remains motionless)
    _bhGroup.rotation.y = elapsedTime * 0.05;
    _bhGroup.rotation.x = Math.sin(elapsedTime * 0.2) * 0.025; // gravity drift wobble

    // 7. Particle system update
    if (_bhParticles) {
      _bhParticles.update(elapsedTime, delta, UNKNOWN.opacity, UNKNOWN.particlePull, spinFactor);
    }

    setGravityStrength(UNKNOWN.gravity);
  }

  // ── Starfield Drift Velocity ─────────────────────────────
  setDriftSpeedMultiplier(STARS.multiplier);

  // ── Galaxy ────────────────────────────────────────────────
  _galaxy.setOpacity(GAL.v);
  if (GAL.v > 0.01) _galaxy.update(elapsedTime);

  // ── Cinematic text ────────────────────────────────────────
  updateCinematicText(_progress);

  // ── Audio: per-frame sector update ──────────────────────────────
  audioManager.update(_progress, delta);

  // ── Ending sequence ───────────────────────────────────────
  if (_progress >= 0.994) {
    playEndingSequence();
  }
}

// ── Journey Timeline ───────────────────────────────────────────
// Total scroll: 900vh → progress 0→1
// Each section's progress range is listed in the comment above it.
//
// Camera z path:  5 → 3.5 → -4 → -5 → -28 → -60 → -72 → -92 → -135

function buildJourneyTimeline() {
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });

  // ───────────────────────────────────────────────────────────
  // S0  Earth Orbit  (0.00 → 0.10)  camera stationary, Earth dominant
  // ───────────────────────────────────────────────────────────
  tl.to('#scroll-indicator', { opacity: 0, duration: 0.04 }, 0.06);

  // ───────────────────────────────────────────────────────────
  // S1  Leaving Earth  (0.10 → 0.30)  gradual departure
  // ───────────────────────────────────────────────────────────

  // Camera drifts away slowly and tilts slightly upward
  tl.to(CAM, {
    z: -4, y: 0.15, fov: 63,
    ease: 'power1.inOut', duration: 0.20,
  }, 0.10);

  // Earth recedes to the side and into the background
  tl.to(EARTH, {
    x: 20, y: -4, z: -45,
    ease: 'power1.inOut', duration: 0.20,
  }, 0.10);

  tl.to(PARALLAX, { v: 0.60, duration: 0.20 }, 0.10);

  // ───────────────────────────────────────────────────────────
  // S2  Engine Charging & Anticipation  (0.30 → 0.40)
  //   Slowly build engine hum, camera pullback, FOV focus, lights charge
  // ───────────────────────────────────────────────────────────

  // Camera pulls back to focus and center horizontally
  tl.to(CAM, {
    z: -3, fov: 54, y: 0,
    ease: 'power2.inOut', duration: 0.10,
  }, 0.30);

  tl.to(EARTH, {
    x: 24, y: -5, z: -60,
    ease: 'power2.inOut', duration: 0.10,
  }, 0.30);

  // Gradually boost sunlight intensity to simulate engine charge glare
  tl.to(LIGHTS, {
    dirIntensity: 3.20,
    ease: 'power2.inOut', duration: 0.10,
  }, 0.30);

  // Stars begin moving slightly faster — engine power starting to spin them
  tl.to(WARP, {
    v: 0.15,
    ease: 'power1.in', duration: 0.10,
  }, 0.30);

  // Background stars rotate faster to build charge anticipation
  tl.to(STARS, {
    multiplier: 2.2,
    ease: 'power1.in', duration: 0.10,
  }, 0.30);

  tl.to(PARALLAX, { v: 0.35, duration: 0.10 }, 0.30);

  // ───────────────────────────────────────────────────────────
  // S3  Warp Corridor  (0.40 → 0.72)
  //   0.40 → 0.48  gradual surge — camera accelerates forward, FOV expands
  //   0.48 → 0.72  corridor cruise — travel at peak warp speed
  // ───────────────────────────────────────────────────────────

  // Surge: camera Z jumps from -3 to -28, FOV stretches out
  tl.to(CAM, {
    z: -28, x: 0, y: 0, fov: 95,
    ease: 'power3.in', duration: 0.08,
  }, 0.40);

  // Warp streaks scale smoothly to full length
  tl.to(WARP, {
    v: 1.0,
    ease: 'power2.in', duration: 0.08,
  }, 0.40);

  // Background stars spin rapidly to create maximum velocity illusion
  tl.to(STARS, {
    multiplier: 15.0,
    ease: 'power2.in', duration: 0.08,
  }, 0.40);

  // Light exposure settles as engine fires
  tl.to(LIGHTS, {
    dirIntensity: 1.40,
    ease: 'power2.out', duration: 0.08,
  }, 0.40);

  // Softened white flash overlay at the moment of peak velocity
  tl.to('#warp-flash', { opacity: 0.65, duration: 0.02 }, 0.42);
  tl.to('#warp-flash', { opacity: 0, ease: 'power2.out', duration: 0.06 }, 0.44);

  // Earth scale drops to 0, disappearing completely in warp
  tl.to(EARTH, {
    scale: 0,
    ease: 'power3.in', duration: 0.06,
  }, 0.40);

  // Cruise: smooth linear motion through the corridor
  tl.to(CAM, {
    z: -62,
    ease: 'none', duration: 0.24,
  }, 0.48);

  tl.to(PARALLAX, { v: 0.10, duration: 0.08 }, 0.40);

  // Subtle camera vibration during cruise
  tl.to(CAM, { fov: 97, ease: 'power1.inOut', duration: 0.06 }, 0.54);
  tl.to(CAM, { fov: 94, ease: 'power1.inOut', duration: 0.06 }, 0.60);

  // ───────────────────────────────────────────────────────────
  // S4  Warp Exit  (0.72 → 0.82)  deceleration, streaks shrink
  // ───────────────────────────────────────────────────────────

  // Decelerate camera, restore standard FOV
  tl.to(CAM, {
    z: -72, fov: 61,
    ease: 'power3.out', duration: 0.10,
  }, 0.72);

  // Star streaks return to normal stars
  tl.to(WARP, {
    v: 0,
    ease: 'power3.out', duration: 0.10,
  }, 0.72);

  // Decelerate background star field rotation to a calm drift
  tl.to(STARS, {
    multiplier: 0.45,
    ease: 'power3.out', duration: 0.10,
  }, 0.72);

  tl.to(CAM, {
    fov: 59,
    ease: 'power1.out', duration: 0.03,
  }, 0.79);

  tl.to(PARALLAX, { v: 0.35, duration: 0.10 }, 0.72);

  // ───────────────────────────────────────────────────────────
  // S5  Nebula Arrival  (0.82 → 0.90)  arrival & volumetric reveal
  // ───────────────────────────────────────────────────────────

  // Camera drifts calmly forward towards nebula
  tl.to(CAM, {
    z: -92, fov: 58,
    ease: 'power1.inOut', duration: 0.08,
  }, 0.82);

  // Staged nebula bloom
  tl.to(NEB, { v: 0.30, ease: 'power1.in', duration: 0.03 }, 0.82);
  tl.to(NEB, { v: 0.92, ease: 'power2.inOut', duration: 0.05 }, 0.85);

  // Fog matches glowing violet interior
  tl.to(FOG, {
    r: 0.035, g: 0.008, b: 0.082,
    ease: 'power1.in', duration: 0.04,
  }, 0.82);
  tl.to(FOG, {
    r: 0.078, g: 0.012, b: 0.145, // #14023a
    ease: 'power2.inOut', duration: 0.04,
  }, 0.86);

  // Soften lighting
  tl.to(LIGHTS, {
    dirIntensity: 0.50,
    ease: 'power1.in', duration: 0.06,
  }, 0.82);
  tl.to(LIGHTS, {
    ambIntensity: 1.60,
    ambR: 0.18, ambG: 0.06, ambB: 0.38,
    hemiIntensity: 0.90,
    ease: 'power1.inOut', duration: 0.08,
  }, 0.82);

  tl.to(PARALLAX, { v: 0.18, duration: 0.08 }, 0.82);

  // ───────────────────────────────────────────────────────────
  // S6  Asteroid Belt  (0.90 → 0.95)  rocky zone entry & exit
  // ───────────────────────────────────────────────────────────

  // Camera glides deeper into the asteroid zone
  tl.to(CAM, {
    z: -125,
    ease: 'power1.out', duration: 0.05,
  }, 0.90);

  // Asteroid density arcs (in → peak → out)
  tl.to(AST, { v: 1.0, ease: 'power2.in',  duration: 0.02 }, 0.90);
  tl.to(AST, { v: 0.0, ease: 'power2.out', duration: 0.03 }, 0.92);

  // Nebula completely fades away
  tl.to(NEB, { v: 0.25, ease: 'power1.inOut', duration: 0.02 }, 0.90);
  tl.to(NEB, { v: 0.00, ease: 'power1.out',   duration: 0.03 }, 0.92);

  // Fog shifts from nebula purple to a dark dusty space grey
  tl.to(FOG, {
    r: 0.008, g: 0.009, b: 0.014, // #08090e dusty grey-black
    ease: 'power2.inOut', duration: 0.02,
  }, 0.90);

  // Ambient lighting dims down as we leave nebula glow
  tl.to(LIGHTS, {
    ambIntensity: 0.70,
    ambR: 0.08, ambG: 0.09, ambB: 0.14,
    hemiIntensity: 0.40,
    ease: 'power1.inOut', duration: 0.02,
  }, 0.90);

  // Fade out directional sun completely
  tl.to(LIGHTS, {
    dirIntensity: 0.00,
    ease: 'power1.out', duration: 0.04,
  }, 0.91);

  tl.to(PARALLAX, { v: 0.15, duration: 0.05 }, 0.90);

  // Background stars slow down inside the asteroid belt
  tl.to(STARS, {
    multiplier: 0.25,
    ease: 'power1.inOut', duration: 0.05,
  }, 0.90);

  // ───────────────────────────────────────────────────────────
  // S7  Deep Space & The Unknown  (0.950 → 0.975)
  //   Calm, isolated drift. Distant black hole singularity appears far ahead.
  // ───────────────────────────────────────────────────────────

  // Camera glides calmly through deep space
  tl.to(CAM, {
    z: -180,
    ease: 'power1.inOut', duration: 0.025,
  }, 0.950);

  // Fog shifts to absolute blackness of deep space
  tl.to(FOG, {
    r: 0.000, g: 0.000, b: 0.000, // absolute dark environment
    ease: 'power1.out', duration: 0.015,
  }, 0.950);

  // Soft ambient lighting drops to almost nothing for isolation
  tl.to(LIGHTS, {
    ambIntensity: 0.05,
    ambR: 0.01, ambG: 0.01, ambB: 0.02, // minimal ambient tint
    hemiIntensity: 0.00,
    ease: 'power2.out', duration: 0.015,
  }, 0.950);

  // Keep camera stabilization, parallax slow drift
  tl.to(PARALLAX, { v: 0.12, duration: 0.025 }, 0.950);

  // Background stars become almost completely static for extreme isolation feel
  tl.to(STARS, {
    multiplier: 0.08,
    ease: 'power2.out', duration: 0.025,
  }, 0.950);

  // Black hole slowly appears far ahead
  tl.to(UNKNOWN, {
    opacity: 0.85,
    scale: 0.8,
    gravity: 0.08,
    spinSpeed: 1.0,
    particlePull: 1.0,
    ease: 'power2.out', duration: 0.025,
  }, 0.950);

  // ───────────────────────────────────────────────────────────
  // S8  The Singularity Climax  (0.975 → 1.000)
  //   Approach → Extreme Lensing → Time Dilation → Fade to Black
  // ───────────────────────────────────────────────────────────

  // 1. Approach & Extreme Lensing (0.975 → 0.988)
  tl.to(CAM, {
    z: -202,
    ease: 'power1.in', duration: 0.013,
  }, 0.975);

  tl.to(UNKNOWN, {
    scale: 1.5,
    gravity: 0.22,
    spinSpeed: 2.5,
    particlePull: 3.2,
    ease: 'power2.in', duration: 0.013,
  }, 0.975);

  // 2. Time Dilation & Gravity Pull (0.988 → 0.995)
  // Camera Z slows down to an extreme crawl (time dilation) as it approaches the horizon
  tl.to(CAM, {
    z: -213.5,
    fov: 76, // FOV expands from spatial distortion
    ease: 'power4.out', duration: 0.007,
  }, 0.988);

  tl.to(UNKNOWN, {
    scale: 2.6, // Black hole dominates the screen
    gravity: 0.38, // Einstein ring peaks
    spinSpeed: 5.8, // Accretion disk spins furiously
    particlePull: 8.0, // Particles accelerate inward
    ease: 'power3.out', duration: 0.007,
  }, 0.988);

  // Intoduce camera shake from gravitational pull
  tl.to(SHAKE, {
    v: 0.08,
    ease: 'power2.in', duration: 0.007,
  }, 0.988);

  // Ambient lights dim completely to black
  tl.to(LIGHTS, {
    ambIntensity: 0.00,
    ease: 'power2.out', duration: 0.007,
  }, 0.988);

  // 3. Fade to Black & Journey End (0.995 → 1.000)
  // Blackout overlay fades in to cover the entire viewport
  tl.to('#blackout-overlay', {
    opacity: 1,
    ease: 'power1.inOut', duration: 0.005,
  }, 0.995);

  // Camera shake dies down once blacked out
  tl.to(SHAKE, {
    v: 0,
    duration: 0.005,
  }, 0.995);

  // Navbar disappears completely in final blackness
  tl.to('#navbar', {
    opacity: 0,
    ease: 'power2.out', duration: 0.005,
  }, 0.995);

  // HUD disappears with the navbar
  tl.to('#spacecraft-hud', {
    opacity: 0,
    ease: 'power2.out', duration: 0.005,
  }, 0.995);

  return tl;
}



