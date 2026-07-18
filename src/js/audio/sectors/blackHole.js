/**
 * src/js/audio/sectors/blackHole.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Soundscape: Black Hole
 * Feeling: Massive, Ancient, Unavoidable, Oppressive
 * 
 * Evolution is driven by global scroll progress (gravityIntensity).
 * ════════════════════════════════════════════════════════════════
 */

import {
  createOscillatorLayer,
  createNoiseGenerator,
  createLFO,
  applyAttack
} from '../synth.js';

export const blackHoleDescriptor = {
  create(ctx, outputBus) {
    // ── Master Output for this sector ──────────────────────────
    const sectorGain = ctx.createGain();
    
    // Global filter to simulate pressure/muffling as you get closer
    const pressureFilter = ctx.createBiquadFilter();
    pressureFilter.type = 'lowpass';
    pressureFilter.frequency.value = 20000; // Open initially
    pressureFilter.Q.value = 0.5;
    
    sectorGain.connect(pressureFilter);
    pressureFilter.connect(outputBus);

    // ── 1. Sub-bass Drone ───────────────────────────────────────
    // Extremely low, triangle wave (32.7Hz = C1)
    const subDrone = createOscillatorLayer(ctx, 'triangle', 32.70, 8, 3);
    subDrone.gain.gain.value = 0;
    
    // Slow sub LFO for pulsing
    const subLfo = createLFO(ctx, 0.1, 0.4, subDrone.gain.gain, 'sine');
    
    subDrone.connect(sectorGain);

    // ── 2. Ancient Oppressive Rumbles ───────────────────────────
    const rumbleNoise = createNoiseGenerator(ctx, 'brown');
    rumbleNoise.gain.gain.value = 0;
    
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 80; // Only sub frequencies
    
    rumbleNoise.connect(rumbleFilter);
    rumbleFilter.connect(sectorGain);
    
    // ── 3. Mid-range Tension (Slow Filter Sweeps) ───────────────
    const tensionPad = createOscillatorLayer(ctx, 'sawtooth', 65.41, 15, 4); // C2, detuned heavily
    tensionPad.gain.gain.value = 0;
    
    const tensionFilter = ctx.createBiquadFilter();
    tensionFilter.type = 'bandpass';
    tensionFilter.frequency.value = 200;
    tensionFilter.Q.value = 2.0;
    
    const tensionFilterLfo = createLFO(ctx, 0.05, 150, tensionFilter.frequency, 'sine');
    
    tensionPad.connect(tensionFilter);
    tensionFilter.connect(sectorGain);
    
    // Stereo Width control via dual panners
    const pannerL = ctx.createStereoPanner();
    const pannerR = ctx.createStereoPanner();
    pannerL.pan.value = -1.0;
    pannerR.pan.value = 1.0;
    
    const splitGain = ctx.createGain();
    sectorGain.disconnect();
    sectorGain.connect(splitGain);
    
    splitGain.connect(pannerL);
    splitGain.connect(pannerR);
    
    pannerL.connect(pressureFilter);
    pannerR.connect(pressureFilter);

    // Track state
    let _started = false;
    let _stopped = false;

    return {
      start() {
        if (_started || _stopped) return;
        _started = true;
        
        subDrone.start();
        subLfo.start();
        rumbleNoise.start();
        tensionPad.start();
        tensionFilterLfo.start();
        
        const now = ctx.currentTime;
        applyAttack(subDrone.gain.gain, now, 0.4, 4.0);
        applyAttack(rumbleNoise.gain.gain, now, 0.6, 5.0);
        applyAttack(tensionPad.gain.gain, now, 0.2, 6.0);
      },
      
      stop() {
        if (_stopped) return;
        _stopped = true;
        
        subDrone.stop();
        subLfo.stop();
        rumbleNoise.stop();
        tensionPad.stop();
        tensionFilterLfo.stop();
        
        try { sectorGain.disconnect(); } catch(e){}
        try { pressureFilter.disconnect(); } catch(e){}
        try { splitGain.disconnect(); } catch(e){}
        try { pannerL.disconnect(); } catch(e){}
        try { pannerR.disconnect(); } catch(e){}
      },
      
      reenter(t) {
        const now = t || ctx.currentTime;
      },

      update(progress, delta, t) {
        if (!_started || _stopped) return;
        
        // Calculate gravity intensity from global scroll progress
        // Black Hole phase spans roughly 0.976 to 1.0
        const startProgress = 0.976;
        const endProgress = 1.0;
        let gravityIntensity = (progress - startProgress) / (endProgress - startProgress);
        gravityIntensity = Math.max(0, Math.min(1, gravityIntensity));
        
        // 1. Gain changes
        // Sub drone gets immensely loud (relatively)
        subDrone.gain.gain.setTargetAtTime(0.4 + gravityIntensity * 0.4, t, 0.1);
        
        // Rumble gets louder
        rumbleNoise.gain.gain.setTargetAtTime(0.6 + gravityIntensity * 0.6, t, 0.1);
        
        // 2. Filter changes
        // High frequencies disappear (simulate gravitational red-shift/pressure)
        const cutoff = 20000 * Math.pow(1 - gravityIntensity, 3) + 100; // Drops from 20k to 100Hz
        pressureFilter.frequency.setTargetAtTime(cutoff, t, 0.1);
        
        // 3. Stereo width narrowing
        // As gravity increases, everything pulls to the center
        pannerL.pan.setTargetAtTime(-1.0 + gravityIntensity * 1.0, t, 0.1);
        pannerR.pan.setTargetAtTime(1.0 - gravityIntensity * 1.0, t, 0.1);
      }
    };
  }
};
