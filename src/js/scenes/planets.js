import * as THREE from 'three';

/**
 * Spawns distant planets (Mars, Jupiter, Saturn) in the background
 * along the camera's path to enhance the space travel illusion.
 * Uses high-fidelity MeshPhongMaterials and procedural canvas maps.
 *
 * @param {THREE.Scene} scene
 * @returns {{ update: Function, group: THREE.Group }}
 */
export function createDistantPlanets(scene) {
  const planetsGroup = new THREE.Group();
  planetsGroup.name = 'DistantPlanets';
  scene.add(planetsGroup);

  const meshes = [];

  // ── 1. MARS (Rust Red, cratered bump map) ──────────────────────
  const marsCanvas = document.createElement('canvas');
  marsCanvas.width = 512;
  marsCanvas.height = 256;
  const mctx = marsCanvas.getContext('2d');
  
  // Base rust orange
  mctx.fillStyle = '#a14a35';
  mctx.fillRect(0, 0, 512, 256);
  
  // Iron-oxide continental details
  mctx.fillStyle = '#7a3120';
  for (let i = 0; i < 22; i++) {
    mctx.beginPath();
    const rx = Math.sin(i * 123.4) * 256 + 256;
    const ry = Math.cos(i * 56.7) * 128 + 128;
    const r = 25 + Math.abs(Math.sin(i)) * 40;
    mctx.arc(rx, ry, r, 0, Math.PI * 2);
    mctx.fill();
  }
  
  // Polar ice caps
  mctx.fillStyle = '#f2f5f9';
  mctx.fillRect(0, 0, 512, 14);
  mctx.fillRect(0, 244, 512, 14);
  
  const marsTex = new THREE.CanvasTexture(marsCanvas);

  // Mars Bump Map (procedural craters)
  const marsBump = document.createElement('canvas');
  marsBump.width = 256;
  marsBump.height = 128;
  const mbctx = marsBump.getContext('2d');
  mbctx.fillStyle = '#808080';
  mbctx.fillRect(0, 0, 256, 128);
  
  // Draw craters (black depression with white illuminated rims)
  for (let i = 0; i < 45; i++) {
    const cx = Math.abs(Math.sin(i * 45.8)) * 256;
    const cy = Math.abs(Math.cos(i * 89.2)) * 128;
    const r = 3 + Math.abs(Math.sin(i)) * 9;
    
    mbctx.strokeStyle = '#ffffff';
    mbctx.lineWidth = 1;
    mbctx.beginPath();
    mbctx.arc(cx, cy, r, 0, Math.PI * 2);
    mbctx.stroke();
    
    mbctx.fillStyle = '#000000';
    mbctx.beginPath();
    mbctx.arc(cx - 0.6, cy - 0.6, r - 0.6, 0, Math.PI * 2);
    mbctx.fill();
  }
  
  const marsBumpTex = new THREE.CanvasTexture(marsBump);

  const marsGeo = new THREE.SphereGeometry(1.6, 32, 32);
  const marsMat = new THREE.MeshPhongMaterial({
    map: marsTex,
    bumpMap: marsBumpTex,
    bumpScale: 0.04,
    shininess: 12,
    specular: new THREE.Color(0x221111)
  });
  const marsMesh = new THREE.Mesh(marsGeo, marsMat);
  marsMesh.name = 'Mars';
  marsMesh.position.set(15, 6, -42);
  planetsGroup.add(marsMesh);
  meshes.push({ mesh: marsMesh, speedY: 0.05, speedX: 0.012 });


  // ── 2. JUPITER (Atmospheric bands & Great Red Spot) ─────────────
  const jupCanvas = document.createElement('canvas');
  jupCanvas.width = 512;
  jupCanvas.height = 256;
  const jctx = jupCanvas.getContext('2d');
  
  // Base golden beige
  jctx.fillStyle = '#e2c098';
  jctx.fillRect(0, 0, 512, 256);
  
  // Wave-band configurations
  const jupBands = [
    { y: 35,  h: 15, color: '#9a5c38' },
    { y: 75,  h: 26, color: '#be7e58' },
    { y: 125, h: 12, color: '#8c4826' },
    { y: 155, h: 20, color: '#a3653f' },
    { y: 195, h: 10, color: '#c59268' }
  ];

  jupBands.forEach(band => {
    jctx.fillStyle = band.color;
    jctx.beginPath();
    for (let x = 0; x <= 512; x += 6) {
      // Turbulence ripples
      const dy = Math.sin(x * 0.07) * 3.5 + Math.sin(x * 0.02) * 1.8;
      if (x === 0) jctx.moveTo(x, band.y + dy);
      else jctx.lineTo(x, band.y + dy);
    }
    jctx.lineTo(512, band.y + band.h);
    for (let x = 512; x >= 0; x -= 6) {
      const dy = Math.sin(x * 0.07) * 3.5 + Math.sin(x * 0.02) * 1.8;
      jctx.lineTo(x, band.y + band.h + dy);
    }
    jctx.closePath();
    jctx.fill();
  });

  // Great Red Spot (oval radial color gradient)
  const spotX = 310;
  const spotY = 145;
  const spotRx = 20;
  const spotRy = 11;
  const spotGrad = jctx.createRadialGradient(spotX, spotY, 2, spotX, spotY, spotRx);
  spotGrad.addColorStop(0, '#c73516');
  spotGrad.addColorStop(0.5, '#ab280a');
  spotGrad.addColorStop(1, 'rgba(140, 72, 38, 0)');
  jctx.fillStyle = spotGrad;
  jctx.beginPath();
  jctx.ellipse(spotX, spotY, spotRx, spotRy, 0, 0, Math.PI * 2);
  jctx.fill();

  const jupTex = new THREE.CanvasTexture(jupCanvas);
  const jupGeo = new THREE.SphereGeometry(4.6, 32, 32);
  const jupMat = new THREE.MeshPhongMaterial({
    map: jupTex,
    shininess: 15,
    specular: new THREE.Color(0x332211)
  });
  const jupMesh = new THREE.Mesh(jupGeo, jupMat);
  jupMesh.name = 'Jupiter';
  jupMesh.position.set(-24, 7, -90);
  planetsGroup.add(jupMesh);
  meshes.push({ mesh: jupMesh, speedY: 0.018, speedX: 0.004 });


  // ── 3. SATURN (Atmospheric bands & double-sided rings) ──────────
  const satCanvas = document.createElement('canvas');
  satCanvas.width = 512;
  satCanvas.height = 256;
  const sctx = satCanvas.getContext('2d');
  
  // Base light yellow
  sctx.fillStyle = '#eed6b3';
  sctx.fillRect(0, 0, 512, 256);
  
  // Soft pastel bands
  const satBands = [
    { y: 50,  h: 18, color: '#dfbe95' },
    { y: 105, h: 22, color: '#cca272' },
    { y: 160, h: 14, color: '#e5ca9f' }
  ];

  satBands.forEach(band => {
    sctx.fillStyle = band.color;
    sctx.fillRect(0, band.y, 512, band.h);
  });

  const satTex = new THREE.CanvasTexture(satCanvas);
  const satGeo = new THREE.SphereGeometry(3.5, 32, 32);
  const satMat = new THREE.MeshPhongMaterial({
    map: satTex,
    shininess: 12,
    specular: new THREE.Color(0x2d2215)
  });
  const satMesh = new THREE.Mesh(satGeo, satMat);
  satMesh.name = 'Saturn';
  satMesh.position.set(22, -6, -135);
  planetsGroup.add(satMesh);
  meshes.push({ mesh: satMesh, speedY: 0.025, speedX: 0.006 });

  // Saturn Rings (high-fidelity linear gradient ring)
  const ringGeo = new THREE.RingGeometry(4.4, 8.2, 64);
  const ringCanvas = document.createElement('canvas');
  ringCanvas.width = 128;
  ringCanvas.height = 16;
  const ringCtx = ringCanvas.getContext('2d');
  const ringGrad = ringCtx.createLinearGradient(0, 0, 128, 0);
  ringGrad.addColorStop(0, 'rgba(191, 160, 107, 0.9)');
  ringGrad.addColorStop(0.3, 'rgba(143, 115, 72, 0.6)');
  ringGrad.addColorStop(0.48, 'rgba(95, 76, 45, 0.1)'); // Cassini division hint
  ringGrad.addColorStop(0.52, 'rgba(95, 76, 45, 0.1)');
  ringGrad.addColorStop(0.7, 'rgba(143, 115, 72, 0.6)');
  ringGrad.addColorStop(1, 'rgba(191, 160, 107, 0.9)');
  ringCtx.fillStyle = ringGrad;
  ringCtx.fillRect(0, 0, 128, 16);

  const ringTex = new THREE.CanvasTexture(ringCanvas);
  const ringMat = new THREE.MeshPhongMaterial({
    map: ringTex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
    shininess: 5
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = Math.PI / 2.3;
  ringMesh.rotation.y = Math.PI / 12;
  satMesh.add(ringMesh);

  function update(elapsedTime, delta) {
    // Planetary axis rotation
    meshes.forEach(item => {
      item.mesh.rotation.y += item.speedY * delta;
      item.mesh.rotation.x += item.speedX * delta;
    });
  }

  return { update, group: planetsGroup };
}
