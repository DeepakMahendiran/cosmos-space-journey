/**
 * space-env.js — Phase 1 Earth Orbit environment
 * ─────────────────────────────────────────────────────
 * Calm ambient space details layered on top of the starfield:
 *   • Near-camera dust motes (depth parallax)
 *   • Rare shooting stars (infrequent, subtle streaks)
 */

import * as THREE from 'three';

const IS_LOW = window.innerWidth < 768;

// ── Dust field ────────────────────────────────────────────────

function createDustField(scene) {
  const COUNT = IS_LOW ? 90 : 180;
  const positions = new Float32Array(COUNT * 3);
  const velocities = [];

  for (let i = 0; i < COUNT; i++) {
    positions[i * 3 + 0] = (Math.random() - 0.5) * 28;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 18;
    positions[i * 3 + 2] = -Math.random() * 14 - 2;

    velocities.push({
      x: (Math.random() - 0.5) * 0.0008,
      y: (Math.random() - 0.5) * 0.0006,
      z: (Math.random() - 0.5) * 0.0004,
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color:       0xc8d4e8,
    size:        IS_LOW ? 0.025 : 0.035,
    transparent: true,
    opacity:     0.09,
    depthWrite:  false,
    blending:    THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'SpaceDust';
  scene.add(points);

  return {
    points,
    update(delta) {
      const pos = geo.attributes.position.array;
      for (let i = 0; i < COUNT; i++) {
        pos[i * 3 + 0] += velocities[i].x;
        pos[i * 3 + 1] += velocities[i].y;
        pos[i * 3 + 2] += velocities[i].z;

        if (Math.abs(pos[i * 3 + 0]) > 16) velocities[i].x *= -1;
        if (Math.abs(pos[i * 3 + 1]) > 10) velocities[i].y *= -1;
        if (pos[i * 3 + 2] > -1 || pos[i * 3 + 2] < -16) velocities[i].z *= -1;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

// ── Shooting stars ────────────────────────────────────────────

function createShootingStars(scene) {
  const POOL = 3;
  const segments = [];

  for (let i = 0; i < POOL; i++) {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(6);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.LineBasicMaterial({
      color:       0xdde8ff,
      transparent: true,
      opacity:     0,
      blending:    THREE.AdditiveBlending,
      depthWrite:  false,
    });

    const line = new THREE.Line(geo, mat);
    line.visible = false;
    line.frustumCulled = false;
    scene.add(line);

    segments.push({
      line,
      geo,
      mat,
      active: false,
      life:   0,
      maxLife: 0,
      head:   new THREE.Vector3(),
      tail:   new THREE.Vector3(),
      dir:    new THREE.Vector3(),
      speed:  0,
    });
  }

  let _cooldown = 4 + Math.random() * 8;

  function spawnStar() {
    const slot = segments.find(s => !s.active);
    if (!slot) return;

    const theta = Math.random() * Math.PI * 2;
    const phi   = Math.acos(2 * Math.random() - 1);
    const dist  = 55 + Math.random() * 40;

    slot.head.set(
      dist * Math.sin(phi) * Math.cos(theta),
      dist * Math.sin(phi) * Math.sin(theta) * 0.4,
      dist * Math.cos(phi) - 20,
    );

    slot.dir.set(
      (Math.random() - 0.5) * 0.6,
      (Math.random() - 0.5) * 0.25 - 0.15,
      0.4 + Math.random() * 0.35,
    ).normalize();

    slot.speed  = 18 + Math.random() * 22;
    slot.maxLife = 0.55 + Math.random() * 0.35;
    slot.life   = slot.maxLife;
    slot.active = true;
    slot.line.visible = true;
    slot.mat.opacity  = 0.55 + Math.random() * 0.25;
  }

  return {
    update(delta, elapsedTime) {
      _cooldown -= delta;
      if (_cooldown <= 0) {
        spawnStar();
        _cooldown = 14 + Math.random() * 22;
      }

      segments.forEach((slot) => {
        if (!slot.active) return;

        slot.life -= delta;
        if (slot.life <= 0) {
          slot.active = false;
          slot.line.visible = false;
          slot.mat.opacity = 0;
          return;
        }

        const t = slot.life / slot.maxLife;
        slot.head.addScaledVector(slot.dir, slot.speed * delta);
        slot.tail.copy(slot.head).addScaledVector(slot.dir, -2.8 - (1 - t) * 1.2);

        const pos = slot.geo.attributes.position.array;
        pos[0] = slot.tail.x; pos[1] = slot.tail.y; pos[2] = slot.tail.z;
        pos[3] = slot.head.x; pos[4] = slot.head.y; pos[5] = slot.head.z;
        slot.geo.attributes.position.needsUpdate = true;

        slot.mat.opacity = (0.15 + t * 0.65) * (0.4 + Math.sin(elapsedTime * 40) * 0.05);
      });
    },
  };
}

// ── Public API ────────────────────────────────────────────────

export function createSpaceEnvironment(scene) {
  const dust    = createDustField(scene);
  const meteors = createShootingStars(scene);

  return {
    update(elapsedTime, delta) {
      dust.update(delta);
      meteors.update(delta, elapsedTime);
    },
  };
}
