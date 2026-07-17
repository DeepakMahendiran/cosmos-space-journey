import * as THREE from 'three';

/**
 * Creates and animates a particle points system that represents
 * turbulent embers spiraling inward toward the event horizon.
 * Particles rotate faster and pull inward quicker as they approach the center.
 *
 * @param {THREE.Group} parentGroup - The tilted black hole group.
 * @returns {{ update: Function, points: THREE.Points }}
 */
export function createBlackHoleParticles(parentGroup) {
  const count = 480;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  // Particle properties
  const theta = new Float32Array(count);
  const radius = new Float32Array(count);
  const height = new Float32Array(count);
  const speed = new Float32Array(count);

  const colorOuter = new THREE.Color(0x3d1b7a); // cosmic purple
  const colorMid = new THREE.Color(0x7ce7ff);   // cyan glow
  const colorInner = new THREE.Color(0xeef7ff); // soft white-hot

  // Initialize particle states with staggered radii along the accretion disk
  for (let i = 0; i < count; i++) {
    resetParticle(i);
    radius[i] = 1.7 + Math.random() * 6.8;
  }

  function resetParticle(i) {
    theta[i] = Math.random() * Math.PI * 2;
    radius[i] = 6.8 + Math.random() * 1.7; // Start near the outer accretion ring
    height[i] = (Math.random() - 0.5) * 1.2; // Slight puffiness
    speed[i] = 0.85 + Math.random() * 1.3;
  }

  // Create a high-quality soft circular dot canvas texture for point embers
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.3, 'rgba(255, 255, 255, 0.8)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 16);

  const texture = new THREE.CanvasTexture(canvas);

  const material = new THREE.PointsMaterial({
    size: 0.15,
    map: texture,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const points = new THREE.Points(geometry, material);
  parentGroup.add(points);

  /**
   * Update particle positions and colors based on time delta
   * and current timeline animation pull and spin multipliers.
   *
   * @param {number} elapsedTime
   * @param {number} delta
   * @param {number} globalOpacity - Overall fade of the black hole
   * @param {number} pullMultiplier - Inward pull multiplier (UNKNOWN.particlePull)
   * @param {number} spinMultiplier - Angular rotation speed multiplier (UNKNOWN.spinSpeed)
   */
  function update(elapsedTime, delta, globalOpacity, pullMultiplier, spinMultiplier) {
    material.opacity = globalOpacity * 0.85;

    const posAttr = geometry.attributes.position;
    const colAttr = geometry.attributes.color;

    for (let i = 0; i < count; i++) {
      // 1. Spiral inward: pull velocity scales quadratically (gravity pulling stronger near center)
      const pullSpeed = (2.2 / (radius[i] * radius[i])) * speed[i] * pullMultiplier;
      radius[i] -= pullSpeed * delta;

      // 2. Differential rotation: angular speed scales inversely with radius
      const rotSpeed = (3.4 / radius[i]) * speed[i] * spinMultiplier;
      theta[i] += rotSpeed * delta;

      // 3. Accretion plane collapse: vertical heights flatten out as they get closer to the horizon
      height[i] *= 0.985;

      // 4. Reset if they fall beyond the event horizon threshold
      if (radius[i] < 1.6) {
        resetParticle(i);
      }

      // Convert local coordinates in the flat XY plane of the tilted sub-group
      const x = radius[i] * Math.cos(theta[i]);
      const y = radius[i] * Math.sin(theta[i]);
      const z = height[i];

      posAttr.setXYZ(i, x, y, z);

      // Color interpolation based on proximity to the horizon:
      // Inner (white-hot) -> Middle (cyan) -> Outer (purple)
      let c;
      if (radius[i] < 3.2) {
        const t = (radius[i] - 1.7) / (3.2 - 1.7);
        c = colorInner.clone().lerp(colorMid, t);
      } else {
        const t = Math.min(1.0, (radius[i] - 3.2) / (6.8 - 3.2));
        c = colorMid.clone().lerp(colorOuter, t);
      }

      colAttr.setXYZ(i, c.r, c.g, c.b);
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  return { update, points };
}
