/**
 * src/js/audio/index.js
 * ─────────────────────────────────────────────
 * Clean barrel export for the COSMOS audio system.
 * Import from here — never import AudioManager.js directly.
 *
 * Usage:
 *   import { audioManager, initAudio } from '../audio/index.js';
 */

export { audioManager, SECTOR_BOUNDARIES } from './AudioManager.js';
export { PLACEHOLDER_SECTORS }             from './placeholders.js';

/**
 * One-call convenience initialiser.
 * Registers all placeholder sectors and calls audioManager.init().
 *
 * In Phase 2, swap the placeholder registration for real soundscapes.
 */
export async function initAudio() {
  const { audioManager }          = await import('./AudioManager.js');
  const { PLACEHOLDER_SECTORS }   = await import('./placeholders.js');
  const { earthOrbitDescriptor }     = await import('./sectors/earthOrbit.js');
  const { blackHoleDescriptor }      = await import('./sectors/blackHole.js');
  const { leavingEarthDescriptor }   = await import('./sectors/leavingEarth.js');
  const { engineChargingDescriptor } = await import('./sectors/engineCharging.js');
  const { warpCorridorDescriptor }   = await import('./sectors/warpCorridor.js');
  // Phase 3B
  const { warpExitDescriptor }       = await import('./sectors/warpExit.js');
  const { nebulaDescriptor }         = await import('./sectors/nebula.js');
  const { asteroidBeltDescriptor }   = await import('./sectors/asteroidBelt.js');
  const { deepSpaceDescriptor }      = await import('./sectors/deepSpace.js');

  // Register placeholder sectors first (covers remaining gaps)
  Object.entries(PLACEHOLDER_SECTORS).forEach(([name, descriptor]) => {
    audioManager.registerSector(name, descriptor);
  });

  // Override with real Phase 2 + 3A + 3B implementations
  audioManager.registerSector('earth-orbit',     earthOrbitDescriptor);
  audioManager.registerSector('black-hole',      blackHoleDescriptor);
  audioManager.registerSector('leaving-earth',   leavingEarthDescriptor);
  audioManager.registerSector('engine-charging', engineChargingDescriptor);
  audioManager.registerSector('warp-corridor',   warpCorridorDescriptor);
  // Phase 3B
  audioManager.registerSector('warp-exit',       warpExitDescriptor);
  audioManager.registerSector('nebula',          nebulaDescriptor);
  audioManager.registerSector('asteroid-belt',   asteroidBeltDescriptor);
  audioManager.registerSector('deep-space',      deepSpaceDescriptor);

  audioManager.init();

  console.log('[Audio] Phase 3B complete — all 9 sectors active: Earth Orbit → Leaving Earth → Engine Charging → Warp Corridor → Warp Exit → Nebula → Asteroid Belt → Deep Space → Black Hole.');
  return audioManager;
}
