/**
 * lights.js  — Phase 1 Earth Orbit lighting
 * ─────────────────────────────────────────────────────
 * Directional sun + cool rim for a visible night-side terminator,
 * soft hemisphere fill, and PCF shadows on the Earth sphere.
 */

import * as THREE from 'three';

export function createLights(scene) {

  const ambient = new THREE.AmbientLight(0x0e1028, 0.85);
  scene.add(ambient);

  const directional = new THREE.DirectionalLight(0xfff0dc, 2.35);
  directional.position.set(6, 2.5, 4);
  directional.castShadow = true;

  directional.shadow.camera.near   = 0.5;
  directional.shadow.camera.far    = 500;
  directional.shadow.camera.left   = -10;
  directional.shadow.camera.right  =  10;
  directional.shadow.camera.top    =  10;
  directional.shadow.camera.bottom = -10;
  directional.shadow.mapSize.width  = 2048;
  directional.shadow.mapSize.height = 2048;
  directional.shadow.bias = -0.00008;
  directional.shadow.normalBias = 0.012;
  scene.add(directional);

  const hemisphere = new THREE.HemisphereLight(0x2a1a55, 0x030610, 0.55);
  scene.add(hemisphere);

  const rim = new THREE.DirectionalLight(0x1e4fcc, 1.1);
  rim.position.set(-7, 0.5, -2);
  scene.add(rim);

  const nightFill = new THREE.DirectionalLight(0x223355, 0.35);
  nightFill.position.set(-4, -1, 3);
  scene.add(nightFill);

  const topFill = new THREE.DirectionalLight(0x667799, 0.18);
  topFill.position.set(0, 9, 2);
  scene.add(topFill);

  return { ambient, directional, hemisphere, rim, nightFill, topFill };
}
