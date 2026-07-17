/**
 * earth.js
 * ─────────────────────────────────────────────────────
 * Creates the cinematic Three.js Earth for the Hero section.
 *
 * Architecture:
 *   earthGroup          (THREE.Group — the root transform)
 *   ├── earthMesh       (SphereGeometry + MeshPhongMaterial)
 *   │     diffuse, normalMap, specularMap loaded from CDN
 *   ├── cloudMesh       (slightly larger sphere, alpha cloud texture)
 *   ├── atmosphereMesh  (Fresnel shader — inner atmospheric glow)
 *   └── haloMesh        (BackSide Fresnel — outer blue halo ring)
 *
 * GSAP controls:
 *   • earthGroup.scale   — entrance animation (hero.js)
 *   • earthGroup.position.y — infinite float (hero.js)
 *
 * Internal update():
 *   • earthMesh.rotation.y  — slow Earth spin
 *   • cloudMesh.rotation.y  — slightly faster cloud spin
 *   • earthGroup.rotation.x/y — mouse parallax tilt (subtle)
 *
 * Textures sourced from jsDelivr CDN (three.js GitHub r167):
 *   earth_atmos_2048.jpg  — diffuse with atmosphere haze
 *   earth_normal_2048.jpg — surface normal map
 *   earth_specular_2048.jpg — ocean specularity
 *   earth_clouds_1024.png — cloud alpha map
 * ─────────────────────────────────────────────────────
 */

import * as THREE from 'three';
import { smoothMouse } from './input.js';

// ── CDN Base ──────────────────────────────────────────────────
const CDN = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r167/examples/textures/planets/';

// ── Earth Configuration ───────────────────────────────────────
const EARTH_RADIUS       = 1.55;   // Reduced from 1.8 (~14% smaller)
const CLOUD_RADIUS       = 1.584;  // Proportional: EARTH_RADIUS * 1.022
const ATMO_RADIUS        = 1.620;  // Thin shell: EARTH_RADIUS * 1.045
const HALO_RADIUS        = 1.860;  // Softer outer bloom: EARTH_RADIUS * 1.20
const SEGMENTS           = 64;

const EARTH_SPIN_SPEED   = 0.00038;
const CLOUD_SPIN_SPEED   = 0.00052;
const MOUSE_TILT_LERP    = 0.014;
const BREATH_SPEED       = 0.35;   // Breathing scale oscillation speed
const BREATH_AMPLITUDE   = 0.008;  // Very subtle ±0.8% scale pulse

// ── Fresnel Shader (reused for both atmosphere and halo) ──────
const FRESNEL_VERT = /* glsl */`
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vNormal  = normalize(normalMatrix * normal);
    vec4 mv  = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRESNEL_FRAG = /* glsl */`
  uniform vec3  uColor;
  uniform float uPower;
  uniform float uIntensity;

  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float fresnel = 1.0 - max(dot(vNormal, vViewDir), 0.0);
    fresnel = pow(fresnel, uPower) * uIntensity;
    gl_FragColor = vec4(uColor, fresnel);
  }
`;

// ── Helpers ───────────────────────────────────────────────────

function makeFresnelMaterial(color, power, intensity, side) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor:     { value: new THREE.Color(color) },
      uPower:     { value: power },
      uIntensity: { value: intensity },
    },
    vertexShader:   FRESNEL_VERT,
    fragmentShader: FRESNEL_FRAG,
    side,
    transparent: true,
    blending:    THREE.AdditiveBlending,
    depthWrite:  false,
  });
}

// ── Earth Factory ─────────────────────────────────────────────

/**
 * Builds the full Earth system and adds it to the scene.
 *
 * @param {THREE.Scene} scene
 * @returns {{
 *   earthGroup:      THREE.Group,
 *   atmosphereMat:   THREE.ShaderMaterial,
 *   update:          Function
 * }}
 */
export function createEarth(scene) {
  const loader = new THREE.TextureLoader();

  // ── Load Textures ─────────────────────────────────
  // TextureLoader is non-blocking — meshes appear immediately,
  // textures fill in as they arrive (graceful progressive load).
  const texDiffuse  = loader.load(CDN + 'earth_atmos_2048.jpg');
  const texNormal   = loader.load(CDN + 'earth_normal_2048.jpg');
  const texSpecular = loader.load(CDN + 'earth_specular_2048.jpg');
  const texClouds   = loader.load(CDN + 'earth_clouds_1024.png');

  // Ensure colour-managed output matches renderer sRGB
  texDiffuse.colorSpace  = THREE.SRGBColorSpace;
  texClouds.colorSpace   = THREE.SRGBColorSpace;

  // ── Group (all transforms applied here) ───────────
  const earthGroup = new THREE.Group();
  earthGroup.name  = 'EarthSystem';

  // Pushed further right (3.4 vs 3.0) to give typography more breathing room.
  // At FOV=60, camera z=5: half-width ≈ 5.8 units → x=3.4 ≈ 79% from center.
  earthGroup.position.set(3.4, 0.0, 0.0);
  scene.add(earthGroup);

  // ── Earth Surface ─────────────────────────────────
  const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, SEGMENTS, SEGMENTS);
  const earthMat = new THREE.MeshPhongMaterial({
    map:         texDiffuse,
    normalMap:   texNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    specularMap: texSpecular,
    specular:    new THREE.Color(0x4488bb),
    shininess:   24,
    emissive:    new THREE.Color(0x061220),
    emissiveIntensity: 0.14,
  });

  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  earthMesh.castShadow    = true;
  earthMesh.receiveShadow = true;
  earthGroup.add(earthMesh);

  // ── Cloud Layer ───────────────────────────────────
  // A separate sphere slightly above the surface.
  // Clouds rotate a little faster than the Earth beneath.
  const cloudGeo = new THREE.SphereGeometry(CLOUD_RADIUS, SEGMENTS, SEGMENTS);
  const cloudMat = new THREE.MeshPhongMaterial({
    map:         texClouds,
    transparent: true,
    opacity:     0.68,
    depthWrite:  false,
    blending:    THREE.NormalBlending,
  });

  const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
  earthGroup.add(cloudMesh);

  // ── Inner Atmosphere (Fresnel, FrontSide) ─────────
  // Tighter rim: power raised from 3.5 → 4.5 makes the rim
  // narrower and crisper, closer to real atmospheric scattering.
  const atmosphereGeo = new THREE.SphereGeometry(ATMO_RADIUS, SEGMENTS, SEGMENTS);
  const atmosphereMat = makeFresnelMaterial(
    0x6aabff,
    4.2,
    0.62,
    THREE.FrontSide
  );
  const atmosphereMesh = new THREE.Mesh(atmosphereGeo, atmosphereMat);
  earthGroup.add(atmosphereMesh);

  // ── Outer Halo (Fresnel, BackSide) ────────────────
  // Softer, more spread-out bloom. Smaller radius keeps it
  // proportional to the reduced Earth size.
  const haloGeo = new THREE.SphereGeometry(HALO_RADIUS, 48, 48);
  const haloMat = makeFresnelMaterial(
    0x2a55cc,
    1.8,
    0.10,
    THREE.BackSide
  );
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  earthGroup.add(haloMesh);

  // ── Mouse tilt targets ────────────────────────────
  // Applied to earthMesh, NOT earthGroup.
  // This keeps earthGroup.rotation free for GSAP entrance animation.
  const _tiltTarget = { x: 0, y: 0 };

  // Flag set once entrance animation completes
  let _mouseEnabled = false;
  setTimeout(() => { _mouseEnabled = true; }, 2600);

  // ── Update (called every frame from animation.js) ─

  /**
   * @param {number} elapsedTime - Total seconds since start
   * @param {number} delta       - Seconds since last frame
   */
  function update(elapsedTime, delta) {
    // ── Spin ─────────────────────────────────────────
    earthMesh.rotation.y += EARTH_SPIN_SPEED;
    cloudMesh.rotation.y += CLOUD_SPIN_SPEED;

    // ── Breathing scale ───────────────────────────────
    // Very subtle sinusoidal scale pulse — makes the Earth
    // feel alive without any visible deformation.
    const breath = 1.0 + Math.sin(elapsedTime * BREATH_SPEED) * BREATH_AMPLITUDE;
    earthGroup.scale.setScalar(
      // Multiply by current scale so GSAP entrance scale-in
      // is preserved (both are multiplicative via the RAF update).
      // NOTE: GSAP sets scale directly during entrance; after
      // _mouseEnabled fires we're past that so this is safe.
      _mouseEnabled ? breath : earthGroup.scale.x
    );

    // ── Mouse tilt (starts after entrance) ────────────
    if (_mouseEnabled) {
      _tiltTarget.y = smoothMouse.x * 0.042;
      _tiltTarget.x = -smoothMouse.y * 0.026;

      // Lerp tilt — clamped to avoid fighting the float animation
      earthGroup.rotation.y +=
        (_tiltTarget.y - earthGroup.rotation.y) * MOUSE_TILT_LERP;
      earthGroup.rotation.x +=
        (_tiltTarget.x - earthGroup.rotation.x) * MOUSE_TILT_LERP;
    }
  }

  // ── Responsive position ───────────────────────────
  // Adjusts earthGroup.position.x on resize so Earth stays
  // on the right of the hero on desktop/tablet,
  // and centres behind text on mobile.

  function handleResize() {
    const w = window.innerWidth;
    if (w < 640) {
      // Mobile: Earth centred behind text, pushed back in Z
      earthGroup.position.x = 0.3;
      earthGroup.position.z = -1.8;
    } else if (w < 1024) {
      // Tablet: smaller offset, no Z push
      earthGroup.position.x = 1.8;
      earthGroup.position.z = 0;
    } else {
      // Desktop: further right to balance the narrower Earth
      earthGroup.position.x = 3.4;
      earthGroup.position.z = 0;
    }
  }

  window.addEventListener('resize', handleResize);

  return {
    earthGroup,
    atmosphereMat,  // Exposed so hero.js can pulse uIntensity
    update,
  };
}
