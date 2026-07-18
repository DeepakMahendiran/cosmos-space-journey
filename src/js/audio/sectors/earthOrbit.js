/**
 * src/js/audio/sectors/earthOrbit.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Soundscape: Earth Orbit
 * Feeling: Safe, Peaceful, Hopeful, Calm
 * ════════════════════════════════════════════════════════════════
 */

import {
  createOscillatorLayer,
  createNoiseGenerator,
  createLFO,
  createAutoPanner,
  createReverb,
  applyAttack
} from '../synth.js';

export const earthOrbitDescriptor = {
  create(ctx, outputBus) {
    // ── Master Output for this sector ──────────────────────────
    const sectorGain = ctx.createGain();
    sectorGain.connect(outputBus);

    // ── 1. Reverb Send ──────────────────────────────────────────
    const reverb = createReverb(ctx, 3.5, 3.0);
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.4;
    reverb.connect(reverbGain);
    reverbGain.connect(sectorGain);

    // ── 2. Warm Synth Pads ─────────────────────────────────────
    // Base frequency (e.g. A2 = 110Hz or C3 = 130.81Hz)
    const baseFreq = 130.81; 
    
    // Low warm pad (sine)
    const padLow = createOscillatorLayer(ctx, 'sine', baseFreq, 5, 2);
    padLow.gain.gain.value = 0; // Starts silent, fades in
    const pannerLow = createAutoPanner(ctx, 0.05, 0.3); // Slow, subtle pan
    padLow.connect(pannerLow.panner);
    pannerLow.connect(sectorGain);
    pannerLow.connect(reverb);

    // Mid hopeful pad (triangle) - fifth above (G3 = 196Hz)
    const padMid = createOscillatorLayer(ctx, 'triangle', 196.00, 8, 3);
    padMid.gain.gain.value = 0;
    const pannerMid = createAutoPanner(ctx, 0.07, 0.4);
    padMid.connect(pannerMid.panner);
    pannerMid.connect(sectorGain);
    pannerMid.connect(reverb);

    // ── 3. Soft Spacecraft Hum ─────────────────────────────────
    const humNoise = createNoiseGenerator(ctx, 'pink');
    humNoise.gain.gain.value = 0;
    
    // Low pass filter to make it sound like distant rumbles
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 250;
    
    // Gentle LFO on the filter cutoff to simulate engine breathing
    const humLFO = createLFO(ctx, 0.2, 50, humFilter.frequency, 'sine');
    
    humNoise.connect(humFilter);
    humFilter.connect(sectorGain);

    // ── 4. Tiny UI Confirmation Beeps (Periodic) ───────────────
    // We'll trigger these manually in the update loop or randomly
    let _lastBeep = 0;
    const beepGain = ctx.createGain();
    beepGain.gain.value = 0;
    beepGain.connect(reverb); // Mostly wet signal for a spacious feel
    beepGain.connect(sectorGain);
    
    const beepOsc = ctx.createOscillator();
    beepOsc.type = 'sine';
    beepOsc.frequency.value = 1046.50; // C6
    beepOsc.connect(beepGain);
    
    // Track state
    let _started = false;
    let _stopped = false;

    return {
      start() {
        if (_started || _stopped) return;
        _started = true;
        
        padLow.start();
        padMid.start();
        pannerLow.start();
        pannerMid.start();
        humNoise.start();
        humLFO.start();
        beepOsc.start();
        
        // Gentle ADSR attack (fade in) over 3 seconds
        const now = ctx.currentTime;
        applyAttack(padLow.gain.gain, now, 0.35, 3.0);
        applyAttack(padMid.gain.gain, now, 0.25, 4.0);
        applyAttack(humNoise.gain.gain, now, 0.08, 2.0);
      },
      
      stop() {
        if (_stopped) return;
        _stopped = true;
        
        padLow.stop();
        padMid.stop();
        pannerLow.stop();
        pannerMid.stop();
        humNoise.stop();
        humLFO.stop();
        
        try { beepOsc.stop(); } catch(e){}
        
        // Disconnect nodes to allow garbage collection
        try { sectorGain.disconnect(); } catch(e){}
        try { reverb.disconnect(); } catch(e){}
        try { beepGain.disconnect(); } catch(e){}
      },
      
      reenter(t) {
        const now = t || ctx.currentTime;
        _lastBeep = now;
        beepGain.gain.cancelScheduledValues(now);
        beepGain.gain.setValueAtTime(0, now);
        beepGain.gain.linearRampToValueAtTime(0.05, now + 0.05); // Attack
        beepGain.gain.linearRampToValueAtTime(0, now + 0.3); // Release
      },

      update(progress, delta, t) {
        if (!_started || _stopped) return;
        
        // Randomly trigger soft UI beeps every 8-15 seconds
        if (t - _lastBeep > 8 + Math.random() * 7) {
          _lastBeep = t;
          
          // Tiny beep envelope
          beepGain.gain.cancelScheduledValues(t);
          beepGain.gain.setValueAtTime(0, t);
          beepGain.gain.linearRampToValueAtTime(0.05, t + 0.05); // Attack
          beepGain.gain.linearRampToValueAtTime(0, t + 0.3); // Release
        }
      }
    };
  }
};
