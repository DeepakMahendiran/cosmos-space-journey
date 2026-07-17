/**
 * stars.js  — Phase 2 rewrite
 * ─────────────────────────────────────────────────────
 * Major improvements over Phase 1:
 *
 *   DEPTH LAYERS
 *     Three independent Points objects with different
 *     radii ranges and drift speeds create a strong
 *     sense of parallax depth.
 *
 *   TWINKLING
 *     Only 10–15% of stars twinkle, selected randomly
 *     via the `aTwinkle` attribute (0 = static, 1 = twinkle).
 *     Twinkling is slow and unsynchronised (each star has
 *     its own random `aPhase` offset).
 *
 *   COLOR
 *     Stars are predominantly near-white. ~25% receive a
 *     subtle tint: cool blue, warm yellow, or pale lavender.
 *     Never saturated, always natural-looking.
 *
 *   PERFORMANCE
 *     Each layer is one draw call. Time uniform is shared
 *     across layers via a single update loop.
 * ─────────────────────────────────────────────────────
 */

import * as THREE from 'three';

// ── Layer Definitions ─────────────────────────────────────────
//
// radiusMin/Max : distance range from origin (world units)
// sizeMin/Max   : gl_PointSize range
// briMin/Max    : brightness multiplier range
// driftY/X      : rotation delta per second (radians)
// twinklePct    : fraction of stars that twinkle (0–1)
// colorWeight   : probability a star gets a colour tint (0–1)

const LAYERS = [
  // 0 — ultra-distant field (creates infinite depth)
  {
    count:        3200,
    radiusMin:    280,  radiusMax:    600,
    sizeMin:      0.10, sizeMax:      0.55,
    briMin:       0.12, briMax:       0.38,
    driftY:       0.002, driftX:     0.0004,
    twinklePct:   0.0,
    colorWeight:  0.18,
  },
  // 1 — distant background
  {
    count:        2800,
    radiusMin:    120,  radiusMax:    400,
    sizeMin:      0.15, sizeMax:      0.85,
    briMin:       0.22, briMax:       0.55,
    driftY:       0.004, driftX:     0.0008,
    twinklePct:   0.0,
    colorWeight:  0.20,
  },
  // 2 — mid-range
  {
    count:        2000,
    radiusMin:    35,   radiusMax:    120,
    sizeMin:      0.35, sizeMax:      1.6,
    briMin:       0.45, briMax:       0.85,
    driftY:       0.008, driftX:     0.0015,
    twinklePct:   0.10,
    colorWeight:  0.28,
  },
  // 3 — close bright stars
  {
    count:        400,
    radiusMin:    12,   radiusMax:    35,
    sizeMin:      0.7,  sizeMax:      2.8,
    briMin:       0.65, briMax:       1.0,
    driftY:       0.013, driftX:     0.0025,
    twinklePct:   0.12,
    colorWeight:  0.35,
  },
];

// Subtle star tints — colours here are purposely desaturated
const COLOR_PALETTE = [
  [0.88, 0.94, 1.00], // Icy blue-white
  [1.00, 0.96, 0.82], // Warm straw-yellow
  [0.95, 0.88, 1.00], // Pale lavender
];

// ── Shared vertex / fragment GLSL ─────────────────────────────
// (Template literal — interpolated constants baked in at build time)

const VERT = /* glsl */`
  attribute float aSize;
  attribute vec3  aColor;
  attribute float aTwinkle;
  attribute float aPhase;

  uniform float uTime;
  uniform float uDPR;
  uniform float uGravityStrength;

  varying vec3  vColor;
  varying float vAlpha;

  void main() {
    // ── Gravitational Lensing Bend ───────────────────────────
    vec3 pos = position;
    if (uGravityStrength > 0.0) {
      float d = length(pos.xy);
      // Bends stars outward around the line-of-sight Z axis when they are in front of camera
      if (pos.z < 0.0 && d > 0.01) {
        pos.xy += (pos.xy / d) * (uGravityStrength * 14.0 / (d * d + 1.2));
      }
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);

    // ── Selective twinkling ──────────────────────────
    // aTwinkle == 0.0 → static star, 1.0 → twinkling
    float twinkle = mix(
      1.0,
      0.55 + 0.45 * sin(uTime * 0.65 + aPhase),
      aTwinkle
    );

    vColor = aColor;
    vAlpha = twinkle;

    // Size — perspective-attenuated, clamped for reliability
    gl_PointSize = aSize * uDPR * (350.0 / -mvPos.z);
    gl_PointSize = clamp(gl_PointSize, 0.25, 5.5);

    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAG = /* glsl */`
  varying vec3  vColor;
  varying float vAlpha;

  void main() {
    // Smooth circular disc with a bright centre glow
    vec2  uv   = gl_PointCoord - 0.5;
    float d    = length(uv);

    float disc = smoothstep(0.50, 0.20, d);         // soft edge
    float core = pow(1.0 - smoothstep(0.0, 0.45, d), 2.2); // bright centre

    float a = disc * vAlpha;
    if (a < 0.008) discard;

    gl_FragColor = vec4(vColor + core * 0.25, a);
  }
`;

// ── Layer factory ─────────────────────────────────────────────

function buildLayer(cfg) {
  const {
    count, radiusMin, radiusMax,
    sizeMin, sizeMax, briMin, briMax,
    twinklePct, colorWeight,
  } = cfg;

  const positions = new Float32Array(count * 3);
  const sizes     = new Float32Array(count);
  const colors    = new Float32Array(count * 3);
  const twinkles  = new Float32Array(count);
  const phases    = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // ── Spherical position ───────────────────────────
    const r   = THREE.MathUtils.randFloat(radiusMin, radiusMax);
    const th  = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);

    positions[i * 3 + 0] = r * Math.sin(phi) * Math.cos(th);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(th);
    positions[i * 3 + 2] = r * Math.cos(phi);

    // ── Size (skewed-small distribution) ────────────
    const rawSize = THREE.MathUtils.randFloat(sizeMin, sizeMax);
    sizes[i] = Math.max(sizeMin, rawSize * Math.pow(Math.random(), 1.6));

    // ── Colour & brightness ──────────────────────────
    const bri = THREE.MathUtils.randFloat(briMin, briMax);
    let r2 = 1.0, g2 = 1.0, b2 = 1.0;

    if (Math.random() < colorWeight) {
      const tint = COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)];
      r2 = tint[0]; g2 = tint[1]; b2 = tint[2];
    }

    colors[i * 3 + 0] = r2 * bri;
    colors[i * 3 + 1] = g2 * bri;
    colors[i * 3 + 2] = b2 * bri;

    // ── Twinkle ──────────────────────────────────────
    twinkles[i] = Math.random() < twinklePct ? 1.0 : 0.0;
    phases[i]   = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',  new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize',     new THREE.BufferAttribute(sizes,     1));
  geo.setAttribute('aColor',    new THREE.BufferAttribute(colors,    3));
  geo.setAttribute('aTwinkle',  new THREE.BufferAttribute(twinkles,  1));
  geo.setAttribute('aPhase',    new THREE.BufferAttribute(phases,    1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime:            { value: 0 },
      uDPR:             { value: Math.min(window.devicePixelRatio, 2) },
      uGravityStrength: { value: 0.0 },
    },
    vertexShader:   VERT,
    fragmentShader: FRAG,
    transparent:    true,
    depthWrite:     false,
    blending:       THREE.AdditiveBlending,
  });

  return { points: new THREE.Points(geo, mat), mat };
}

// ── Public API ────────────────────────────────────────────────

let _activeLayers = [];
let _driftSpeedMultiplier = 1.0;

/**
 * Dynamically updates the gravity lensing strength uniform in all star layers.
 * @param {number} val - Bending intensity factor
 */
export function setGravityStrength(val) {
  _activeLayers.forEach((layer) => {
    if (layer.mat.uniforms.uGravityStrength) {
      layer.mat.uniforms.uGravityStrength.value = val;
    }
  });
}

/**
 * Dynamically scales the drift rotation speed multiplier of the stars.
 * @param {number} val - speed scale factor
 */
export function setDriftSpeedMultiplier(val) {
  _driftSpeedMultiplier = val;
}

// ── Shooting Stars (Deep Space only) ─────────────────────────
// Rare streaks composed of a short Line segment per star.
// Only spawned when _driftSpeedMultiplier < 0.18 (Deep Space & Black Hole).

const MAX_SHOOTING = 6;

function buildShootingStars(scene) {
  const stars = [];
  const geo = new THREE.BufferGeometry();
  // Two vertices per line (start, end)
  const positions = new Float32Array(MAX_SHOOTING * 2 * 3);
  const opacities  = new Float32Array(MAX_SHOOTING * 2);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aAlpha',   new THREE.BufferAttribute(opacities,  1));

  const mat = new THREE.LineBasicMaterial({
    color:       0xd0e8ff,
    transparent: true,
    opacity:     0,
    blending:    THREE.AdditiveBlending,
    depthWrite:  false,
  });

  // We use a single LineSegments draw call, two vertices per shooting star
  const mesh = new THREE.LineSegments(geo, mat);
  mesh.name = 'ShootingStars';
  scene.add(mesh);

  // Init each star in an inactive state
  for (let i = 0; i < MAX_SHOOTING; i++) {
    stars.push({
      active:    false,
      life:      0,
      maxLife:   0,
      ox: 0, oy: 0, oz: 0,
      dx: 0, dy: 0, dz: 0,
      speed:     0,
      nextFire:  2 + Math.random() * 8,
    });
  }

  function spawnStar(s) {
    // Spawn far ahead in a sphere shell matching star layer 1
    const r  = 120 + Math.random() * 180;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    s.ox = r * Math.sin(ph) * Math.cos(th);
    s.oy = r * Math.sin(ph) * Math.sin(th) * 0.5;
    s.oz = r * Math.cos(ph);
    // Streak direction: random unit vector biased forward
    s.dx = (Math.random() - 0.5) * 2;
    s.dy = (Math.random() - 0.5) * 2;
    s.dz = -(1.5 + Math.random() * 2);
    const len = Math.sqrt(s.dx*s.dx + s.dy*s.dy + s.dz*s.dz);
    s.dx /= len; s.dy /= len; s.dz /= len;
    s.speed   = 22 + Math.random() * 28;
    s.maxLife = 0.28 + Math.random() * 0.22;
    s.life    = 0;
    s.active  = true;
  }

  function update(delta) {
    // Only active in deep space / black hole (multiplier low)
    const inDeepSpace = _driftSpeedMultiplier < 0.18;
    mat.opacity = inDeepSpace ? 0.72 : 0;

    const pos = geo.attributes.position.array;

    for (let i = 0; i < MAX_SHOOTING; i++) {
      const s = stars[i];

      if (!inDeepSpace) {
        s.active   = false;
        s.nextFire = 1 + Math.random() * 4;
        // Zero out positions so no stale lines show
        const base = i * 6;
        for (let j = 0; j < 6; j++) pos[base + j] = 0;
        continue;
      }

      if (!s.active) {
        s.nextFire -= delta;
        if (s.nextFire <= 0) {
          spawnStar(s);
          s.nextFire = 3 + Math.random() * 9;
        }
        const base = i * 6;
        for (let j = 0; j < 6; j++) pos[base + j] = 0;
        continue;
      }

      s.life += delta;
      if (s.life >= s.maxLife) {
        s.active = false;
        const base = i * 6;
        for (let j = 0; j < 6; j++) pos[base + j] = 0;
        continue;
      }

      const t     = s.life / s.maxLife;
      const trail = s.speed * s.maxLife * 0.18; // streak length
      const cx = s.ox + s.dx * s.speed * s.life;
      const cy = s.oy + s.dy * s.speed * s.life;
      const cz = s.oz + s.dz * s.speed * s.life;

      const base = i * 6;
      pos[base + 0] = cx; pos[base + 1] = cy; pos[base + 2] = cz;
      pos[base + 3] = cx - s.dx * trail;
      pos[base + 4] = cy - s.dy * trail;
      pos[base + 5] = cz - s.dz * trail;
    }

    geo.attributes.position.needsUpdate = true;
  }

  return { update };
}

/**
 * Creates all star-field layers and registers them with the scene.
 *
 * @param {THREE.Scene} scene
 * @returns {{ update: Function }}
 */
export function createStarField(scene) {
  const layerObjects = LAYERS.map((cfg, idx) => {
    const { points, mat } = buildLayer(cfg);
    points.name = `StarLayer_${idx}`;
    scene.add(points);
    return { points, mat, driftY: cfg.driftY, driftX: cfg.driftX };
  });

  _activeLayers = layerObjects;

  const shootingStars = buildShootingStars(scene);

  /**
   * Called every frame from animation.js.
   *
   * @param {number} elapsedTime - Total seconds since start
   * @param {number} delta       - Seconds since last frame
   */
  function update(elapsedTime, delta) {
    layerObjects.forEach((layer) => {
      // Advance shared time uniform (drives twinkling)
      layer.mat.uniforms.uTime.value = elapsedTime;

      // Each layer drifts at its own speed → natural depth parallax, scaled by speed multiplier
      layer.points.rotation.y += layer.driftY * delta * _driftSpeedMultiplier;
      layer.points.rotation.x += layer.driftX * delta * _driftSpeedMultiplier;
    });

    // Update shooting stars — only visible in deep space
    shootingStars.update(delta);
  }

  return { update };
}
