/**
 * galaxy.js
 * ─────────────────────────────────────────────────────
 * Procedural spiral galaxy — 80,000 particles (35k on mobile).
 *
 * Structure:
 *   20% dense central core  (white → lavender)
 *   80% 4-arm spiral        (blue, violet, purple, cyan per arm)
 *
 * Uses logarithmic spiral formula:
 *   r = a · e^(b · θ)  with scatter noise
 *
 * Placed at z=-95 — the final destination of the scroll journey.
 */

import * as THREE from 'three';

const IS_LOW    = window.innerWidth < 768 || navigator.hardwareConcurrency <= 4;
const COUNT     = IS_LOW ? 35000 : 80000;
const ARMS      = 4;
const ARM_TURNS = 3.2;  // How many full rotations each arm makes
const GALAXY_Z  = -95;  // World-space Z of galaxy centre

export function createGalaxy(scene) {
  const positions = new Float32Array(COUNT * 3);
  const colors    = new Float32Array(COUNT * 3);

  const coreColors = [
    new THREE.Color(0xfff0ff), // warm white
    new THREE.Color(0xeeeeff), // cool white
    new THREE.Color(0xd0c0ff), // lavender
  ];

  const armColors = [
    new THREE.Color(0x7c3aed), // arm 0 — violet
    new THREE.Color(0x2563eb), // arm 1 — blue
    new THREE.Color(0xc026d3), // arm 2 — fuchsia
    new THREE.Color(0x0ea5e9), // arm 3 — sky blue
  ];

  const coreN = Math.floor(COUNT * 0.20);
  const armN  = COUNT - coreN;

  // ── Dense core ─────────────────────────────────────
  for (let i = 0; i < coreN; i++) {
    const r     = Math.pow(Math.random(), 3) * 2.8; // Power-law → very dense centre
    const theta = Math.random() * Math.PI * 2;
    const phi   = (Math.random() - 0.5) * 0.55;     // Slight vertical scatter

    positions[i * 3 + 0] = r * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * 0.28;
    positions[i * 3 + 2] = r * Math.sin(theta) + GALAXY_Z;

    const t   = r / 2.8; // 0=centre → 1=core edge
    const col = coreColors[0].clone().lerp(coreColors[2], t);
    const b   = 0.5 + (1 - t) * 0.5;
    colors[i * 3 + 0] = col.r * b;
    colors[i * 3 + 1] = col.g * b;
    colors[i * 3 + 2] = col.b * b;
  }

  // ── Spiral arms ────────────────────────────────────
  for (let i = 0; i < armN; i++) {
    const arm       = i % ARMS;
    const armOffset = (arm / ARMS) * Math.PI * 2;
    const t         = Math.random();                    // 0=core → 1=tip
    const angle     = t * ARM_TURNS * Math.PI * 2 + armOffset;
    const radius    = 0.6 + t * 11;                    // 0.6 → 11.6 units from centre
    const scatter   = (0.18 + t * 1.4) * Math.random(); // More scatter toward tips
    const scAngle   = Math.random() * Math.PI * 2;

    positions[(coreN + i) * 3 + 0] = radius * Math.cos(angle) + Math.cos(scAngle) * scatter;
    positions[(coreN + i) * 3 + 1] = (Math.random() - 0.5) * (0.08 + t * 0.55);
    positions[(coreN + i) * 3 + 2] = radius * Math.sin(angle) + Math.sin(scAngle) * scatter + GALAXY_Z;

    const col    = armColors[arm].clone();
    const bright = Math.max(0.12, 1 - t * 0.82); // Core brighter, tips dim
    colors[(coreN + i) * 3 + 0] = col.r * bright;
    colors[(coreN + i) * 3 + 1] = col.g * bright;
    colors[(coreN + i) * 3 + 2] = col.b * bright;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color',    new THREE.BufferAttribute(colors,    3));

  const sprite = makeGalaxySprite(32);

  const mat = new THREE.PointsMaterial({
    size:            0.14,
    map:             sprite,
    vertexColors:    true,
    transparent:     true,
    opacity:         0,
    blending:        THREE.AdditiveBlending,
    depthWrite:      false,
    sizeAttenuation: true,
  });

  const pts  = new THREE.Points(geo, mat);
  pts.name   = 'Galaxy';
  // Tilt the galaxy disk like a real galaxy (not perfectly face-on)
  pts.rotation.x = 0.22;
  scene.add(pts);

  return {
    pts,

    /** @param {number} op - 0 to 1 */
    setOpacity(op) { mat.opacity = op; },

    /** @param {number} elapsedTime */
    update(elapsedTime) {
      // Very slow self-rotation — one full turn takes ~7 minutes
      pts.rotation.y = elapsedTime * 0.013;
    },

    dispose() {
      geo.dispose();
      mat.dispose();
      sprite.dispose();
      scene.remove(pts);
    },
  };
}

function makeGalaxySprite(size) {
  const c    = document.createElement('canvas');
  c.width    = c.height = size;
  const ctx  = c.getContext('2d');
  const h    = size / 2;
  const grad = ctx.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0,    'rgba(255,255,255,1)');
  grad.addColorStop(0.3,  'rgba(200,180,255,0.45)');
  grad.addColorStop(0.65, 'rgba(120,100,200,0.08)');
  grad.addColorStop(1,    'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}
