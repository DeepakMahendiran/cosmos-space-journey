/**
 * warpStreaks.js
 * ─────────────────────────────────────────────────────
 * Hyperspace warp speed effect.
 *
 * Technique: THREE.LineSegments where each line has:
 *   - "tail" fixed at the original star position
 *   - "head" that slides toward origin as warpStrength grows
 * → Stars appear to stretch into light trails rushing toward viewer.
 *
 * Colours: white, blue, purple, pink — additive blending.
 */

import * as THREE from 'three';

const IS_LOW = window.innerWidth < 768;
const COUNT  = IS_LOW ? 380 : 820;

export function createWarpStreaks(scene) {
  const positions = new Float32Array(COUNT * 6); // 2 verts × 3 coords per streak
  const colors    = new Float32Array(COUNT * 6);

  const palette = [
    new THREE.Color(0x99aaff), // blue
    new THREE.Color(0xdd88ff), // purple
    new THREE.Color(0xffffff), // white
    new THREE.Color(0x66aaff), // light blue
    new THREE.Color(0xff99ee), // pink
  ];

  // Place all streaks randomly on a sphere around the origin.
  // Both tail and head start at the same point (zero-length = invisible).
  for (let i = 0; i < COUNT; i++) {
    // Use full sphere — not just a cone — for immersive wrap-around effect
    const theta = Math.random() * Math.PI * 2;
    const phi   = Math.acos(2 * Math.random() - 1);
    const dist  = Math.random() * 16 + 5;

    const x = dist * Math.sin(phi) * Math.cos(theta);
    const y = dist * Math.sin(phi) * Math.sin(theta) * 0.55; // Flatten vertically
    const z = dist * Math.cos(phi) * 0.8 - 8;               // Bias toward front

    // Tail (stays fixed)
    positions[i * 6 + 0] = x;
    positions[i * 6 + 1] = y;
    positions[i * 6 + 2] = z;
    // Head (initially same as tail = zero-length line)
    positions[i * 6 + 3] = x;
    positions[i * 6 + 4] = y;
    positions[i * 6 + 5] = z;

    const col = palette[Math.floor(Math.random() * palette.length)];
    // Tail: very dim (gradient effect)
    colors[i * 6 + 0] = col.r * 0.1;
    colors[i * 6 + 1] = col.g * 0.1;
    colors[i * 6 + 2] = col.b * 0.1;
    // Head: full brightness
    colors[i * 6 + 3] = col.r;
    colors[i * 6 + 4] = col.g;
    colors[i * 6 + 5] = col.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color',    new THREE.BufferAttribute(colors,    3));

  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent:  true,
    opacity:      0,
    blending:     THREE.AdditiveBlending,
    depthWrite:   false,
  });

  const mesh = new THREE.LineSegments(geo, mat);
  mesh.name    = 'WarpStreaks';
  mesh.visible = false;
  scene.add(mesh);

  // Cache original tail positions (never mutated)
  const _tails = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    _tails[i * 3 + 0] = positions[i * 6 + 0];
    _tails[i * 3 + 1] = positions[i * 6 + 1];
    _tails[i * 3 + 2] = positions[i * 6 + 2];
  }

  return {
    mesh,

    /**
     * Called every frame during warp.
     * @param {number} strength - 0 (no warp) → 1 (full warp)
     */
    update(strength) {
      if (strength < 0.005) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      mat.opacity  = Math.min(1, strength * 1.05);

      const pos     = geo.attributes.position.array;
      const stretch = strength * 9; // Max stretch in world units

      for (let i = 0; i < COUNT; i++) {
        const tx = _tails[i * 3 + 0];
        const ty = _tails[i * 3 + 1];
        const tz = _tails[i * 3 + 2];

        // Tail stays put
        pos[i * 6 + 0] = tx;
        pos[i * 6 + 1] = ty;
        pos[i * 6 + 2] = tz;

        // Head slides toward origin (camera)
        const dist = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
        const s    = Math.min(stretch, dist * 0.9); // Never overshoot origin
        pos[i * 6 + 3] = tx - (tx / dist) * s;
        pos[i * 6 + 4] = ty - (ty / dist) * s;
        pos[i * 6 + 5] = tz - (tz / dist) * s;
      }
      geo.attributes.position.needsUpdate = true;
    },

    dispose() {
      geo.dispose();
      mat.dispose();
      scene.remove(mesh);
    },
  };
}
