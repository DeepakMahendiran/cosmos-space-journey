/**
 * nebula.js
 * ─────────────────────────────────────────────────────
 * Procedural volumetric nebula — 5 coloured particle layers
 * with additive blending to create soft, glowing cloud banks.
 *
 * Layers:
 *   0 – Violet haze   (largest, most spread)
 *   1 – Blue tendrils
 *   2 – Pink clusters
 *   3 – Purple wisps
 *   4 – Bright core   (smallest radius, highest density)
 */

import * as THREE from 'three';

const IS_LOW = window.innerWidth < 768 || navigator.hardwareConcurrency <= 4;
const TOTAL  = IS_LOW ? 7000 : 18000;

// Seeded pseudo-random (same seed = same nebula shape every load)
function h(i, s = 1) {
  const x = Math.sin(i * 0.12731 + s * 3.7391) * 43758.5453;
  return x - Math.floor(x);
}

export function createNebula(scene) {
  const group = new THREE.Group();
  group.name  = 'Nebula';
  // Positioned deep ahead, centered in the journey path so it appears far away
  // after warp exit (z = -65) and grows as camera approaches (z = -85)
  group.position.set(0, 0, -110);
  scene.add(group);

  const sprite = makeSoftSprite(64);

  // Volumetric cloud layers: [fractionOfTotal, hexColor, spreadRadius, yCompress, pointSize]
  // Shifted to purple, blue, and cyan tones per requirements
  const LAYERS = [
    [0.32, 0x8b5cf6, 20, 0.28, 0.65], // purple outer haze
    [0.24, 0x2563eb, 15, 0.38, 0.55], // deep blue
    [0.20, 0x0ea5e9, 12, 0.22, 0.50], // cyan arms
    [0.15, 0x06b6d4, 16, 0.18, 0.60], // soft turquoise wisps
    [0.09, 0xd8b4fe,  7, 0.45, 0.45], // lavender-white glowing core
  ];

  const layers = LAYERS.map(([pct, hex, radius, yComp, ptSize], li) => {
    const n    = Math.floor(TOTAL * pct);
    const pos  = new Float32Array(n * 3);
    const col  = new Float32Array(n * 3);
    const base = new THREE.Color(hex);

    for (let i = 0; i < n; i++) {
      // Power distribution → denser toward centre
      const r     = Math.pow(h(i + li * 4000, 13), 0.45) * radius;
      const theta = h(i + li * 4000, 7)  * Math.PI * 2;
      const phi   = h(i + li * 4000, 17) * Math.PI * 2;

      pos[i * 3 + 0] = r * Math.cos(theta) * Math.cos(phi) + (h(i, li + 0.1) - 0.5) * 2.5;
      pos[i * 3 + 1] = r * Math.sin(phi) * yComp            + (h(i, li + 0.3) - 0.5) * 1.0;
      pos[i * 3 + 2] = r * Math.sin(theta) * Math.cos(phi)  + (h(i, li + 0.5) - 0.5) * 2.5;

      const bright = 0.22 + h(i + li * 3000, 29) * 0.78;
      col[i * 3 + 0] = base.r * bright;
      col[i * 3 + 1] = base.g * bright;
      col[i * 3 + 2] = base.b * bright;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color',    new THREE.BufferAttribute(col, 3));

    const mat = new THREE.PointsMaterial({
      size:            ptSize,
      map:             sprite,
      vertexColors:    true,
      transparent:     true,
      opacity:         0,
      blending:        THREE.AdditiveBlending,
      depthWrite:      false,
      sizeAttenuation: true,
    });

    const pts = new THREE.Points(geo, mat);
    pts.rotation.y = li * 0.4; // Each layer rotates independently
    group.add(pts);
    return { pts, mat, geo, driftSpeed: 0.0008 + li * 0.0004 };
  });

  // ── Ambient Floating Dust Particles inside Nebula ──────────
  const dustCount = 450;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  const dustCol = new Float32Array(dustCount * 3);
  const dustColors = [
    new THREE.Color(0xa78bfa), // purple
    new THREE.Color(0x60a5fa), // blue
    new THREE.Color(0x06b6d4), // cyan
  ];

  for (let i = 0; i < dustCount; i++) {
    // Spread widely in a corridor around the camera's path (rel to group position z = -110)
    // Offset by +15 to +55 in Z means coordinates are relative to -110, i.e., Z: -95 to -55
    dustPos[i * 3 + 0] = (Math.random() - 0.5) * 45;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 20;
    dustPos[i * 3 + 2] = 35 + (Math.random() - 0.5) * 45;

    const col = dustColors[Math.floor(Math.random() * dustColors.length)];
    dustCol[i * 3 + 0] = col.r;
    dustCol[i * 3 + 1] = col.g;
    dustCol[i * 3 + 2] = col.b;
  }

  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color',    new THREE.BufferAttribute(dustCol, 3));

  const dustMat = new THREE.PointsMaterial({
    size:            0.20,
    map:             sprite,
    vertexColors:    true,
    transparent:     true,
    opacity:         0,
    blending:        THREE.AdditiveBlending,
    depthWrite:      false,
    sizeAttenuation: true,
  });

  const dustMesh = new THREE.Points(dustGeo, dustMat);
  group.add(dustMesh);

  return {
    group,

    /** @param {number} op - 0 to 1 */
    setOpacity(op) {
      layers.forEach(({ mat }, i) => {
        // Soften peak opacity across all layers to ensure a gentle, atmospheric glow
        mat.opacity = op * (i === 4 ? 0.35 : 0.48);
      });
      // Soft ambient dust visibility
      dustMat.opacity = op * 0.65;
    },

    /** @param {number} elapsedTime */
    update(elapsedTime) {
      layers.forEach(({ pts, mat, driftSpeed }, i) => {
        pts.rotation.y += driftSpeed;
        // Gentle "breathing" X tilt per layer
        pts.rotation.x = Math.sin(elapsedTime * 0.04 + i * 0.9) * 0.018;
        // Volumetric gas breathing — slow, organic size oscillation per layer
        const baseSizes = [0.65, 0.55, 0.50, 0.60, 0.45];
        const breathe   = Math.sin(elapsedTime * 0.07 + i * 1.3) * 0.06;
        mat.size = baseSizes[i] + breathe;
      });
      // Slow ambient dust drift in space
      dustMesh.rotation.y = elapsedTime * 0.010;
      dustMesh.rotation.x = Math.sin(elapsedTime * 0.03) * 0.012;
    },

    dispose() {
      layers.forEach(({ pts, mat, geo }) => {
        geo.dispose();
        mat.dispose();
        group.remove(pts);
      });
      dustGeo.dispose();
      dustMat.dispose();
      group.remove(dustMesh);
      sprite.dispose();
      scene.remove(group);
    },
  };
}

// ── Helpers ────────────────────────────────────────────────────

function makeSoftSprite(size) {
  const c    = document.createElement('canvas');
  c.width    = c.height = size;
  const ctx  = c.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0,    'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1,    'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}
