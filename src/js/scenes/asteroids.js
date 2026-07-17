import * as THREE from 'three';

const IS_LOW = window.innerWidth < 768;
const COUNT  = IS_LOW ? 90 : 220; // Denser asteroid field for "hundreds of unique asteroids"

function makeRockGeometry() {
  // Detail=1 → 80 triangles — low-poly look, great performance
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position.array;

  // Displace each vertex by a random factor to break uniformity
  for (let i = 0; i < pos.length; i += 3) {
    const n = 0.60 + Math.random() * 0.75; // 0.60–1.35 range
    pos[i]     *= n;
    pos[i + 1] *= n;
    pos[i + 2] *= n;
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals(); // Recompute normals after deformation
  return geo;
}

export function createAsteroids(scene) {
  const geo = makeRockGeometry();
  const mat = new THREE.MeshStandardMaterial({
    color:       0x8898aa,
    roughness:   0.85,
    metalness:   0.15,
    transparent: true,
    opacity:     0,
  });

  const instMesh = new THREE.InstancedMesh(geo, mat, COUNT);
  instMesh.name  = 'Asteroids';
  instMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(instMesh);

  const dummy = new THREE.Object3D();

  // Generate per-instance data
  const instances = Array.from({ length: COUNT }, (_, i) => {
    // 15% large close-passing rocks, 30% tiny rotating debris, rest medium-small
    const bigThreshold  = Math.floor(COUNT * 0.15);
    const dustThreshold = Math.floor(COUNT * 0.45);
    const isBig  = i < bigThreshold;
    const isDust = !isBig && i < dustThreshold;

    const scale = isBig  ? 0.55 + Math.random() * 0.65  // Large: 0.55–1.20
                : isDust ? 0.012 + Math.random() * 0.025 // Tiny debris: 0.012–0.037
                :          0.06  + Math.random() * 0.28;  // Medium-small: 0.06–0.34

    return {
      pos: new THREE.Vector3(
        (Math.random() - 0.5) * (isBig ? 12 : 50),
        (Math.random() - 0.5) * (isBig ?  4 : 20),
        -110 + (Math.random() - 0.5) * 60,
      ),
      rotAxis:  new THREE.Vector3(Math.random(), Math.random(), Math.random()).normalize(),
      rotAngle: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() < 0.5 ? 1 : -1) * (isDust ? 0.02 + Math.random() * 0.04 : 0.003 + Math.random() * 0.012),
      scale,
    };
  });

  // Set initial matrices
  instances.forEach((inst, i) => {
    dummy.position.copy(inst.pos);
    dummy.quaternion.setFromAxisAngle(inst.rotAxis, inst.rotAngle);
    dummy.scale.setScalar(inst.scale);
    dummy.updateMatrix();
    instMesh.setMatrixAt(i, dummy.matrix);
  });
  instMesh.instanceMatrix.needsUpdate = true;

  return {
    instMesh,

    /** @param {number} op - 0 to 1 */
    setOpacity(op) { mat.opacity = op; },

    /**
     * Per-frame rotation update and camera avoidance/shake calculation.
     * @param {number} elapsedTime
     * @param {number} cameraZ
     * @returns {{ avoidX: number, avoidY: number, shake: number }}
     */
    update(elapsedTime, cameraZ) {
      let avoidX = 0;
      let avoidY = 0;
      let shake = 0;

      instances.forEach((inst, i) => {
        inst.rotAngle += inst.rotSpeed;
        dummy.position.copy(inst.pos);
        dummy.quaternion.setFromAxisAngle(inst.rotAxis, inst.rotAngle);
        dummy.scale.setScalar(inst.scale);
        dummy.updateMatrix();
        instMesh.setMatrixAt(i, dummy.matrix);

        // ── Camera Avoidance & Proximity Shake ──────────────────
        const distZ = inst.pos.z - cameraZ;
        
        // Check if the asteroid is in front of or slightly behind the camera
        // (within 10 units of the camera's Z plane)
        if (Math.abs(distZ) < 10) {
          // Weight peaks when camera is exactly at the asteroid's Z position
          const weight = Math.exp(-Math.pow(distZ / 4, 2));
          
          // Lateral distance from the baseline path (0, 0)
          const latDist = Math.sqrt(inst.pos.x * inst.pos.x + inst.pos.y * inst.pos.y) || 1;
          
          // If the asteroid is close to the camera path laterally (within 7 units)
          if (latDist < 7) {
            const force = (7 - latDist) * 0.18 * weight;
            // Push camera in the opposite direction
            avoidX -= (inst.pos.x / latDist) * force;
            avoidY -= (inst.pos.y / latDist) * force;
            
            // Only large asteroids shake the camera
            if (inst.scale > 0.5) {
              const shk = (7 - latDist) * 0.015 * weight;
              if (shk > shake) {
                shake = shk;
              }
            }
          }
        }
      });
      instMesh.instanceMatrix.needsUpdate = true;

      return { avoidX, avoidY, shake };
    },

    dispose() {
      geo.dispose();
      mat.dispose();
      scene.remove(instMesh);
    },
  };
}

