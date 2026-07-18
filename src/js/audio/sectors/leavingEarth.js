/**
 * src/js/audio/sectors/leavingEarth.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Soundscape: Leaving Earth
 * Feeling: Hopeful, Purposeful, Beginning a journey
 *
 * Continuous layers + randomised one-shot events.
 * ════════════════════════════════════════════════════════════════
 */

import {
  createOscillatorLayer,
  createNoiseGenerator,
  createLFO,
  createAutoPanner,
  createReverb,
  applyAttack,
} from '../synth.js';

export const leavingEarthDescriptor = {
  create(ctx, outputBus) {

    // ── Tracking ────────────────────────────────────────────────
    let _started = false;
    let _stopped = false;
    let _lastOneShot = 0;         // audio-time of last one-shot
    let _nextOneShotDelay = 3.0;  // initial gap (seconds)
    let _activeOneShots = 0;

    // ── Master output for this sector ───────────────────────────
    const sectorOut = ctx.createGain();
    sectorOut.gain.value = 0;
    sectorOut.connect(outputBus);

    // Short reverb tail — still in the spacecraft, not deep space
    const reverb = createReverb(ctx, 1.2, 3.5);
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.18;
    reverb.connect(reverbSend);
    reverbSend.connect(sectorOut);

    // ── Layer 1: Engine thruster oscillators (low rumble) ───────
    // C1 = 32.7 Hz base, triangle for warmth
    const thrusterOscs = createOscillatorLayer(ctx, 'triangle', 55.0, 6, 3);
    const thrusterFilter = ctx.createBiquadFilter();
    thrusterFilter.type = 'lowpass';
    thrusterFilter.frequency.value = 320;
    thrusterFilter.Q.value = 0.8;

    // Slow filter drift — engine breathing
    const thrusterFilterLFO = createLFO(ctx, 0.07, 45, thrusterFilter.frequency, 'sine');

    thrusterOscs.connect(thrusterFilter);
    thrusterFilter.connect(sectorOut);

    // ── Layer 2: Propulsion noise (thruster exhaust) ─────────────
    const exhaustNoise = createNoiseGenerator(ctx, 'brown');
    const exhaustFilter = ctx.createBiquadFilter();
    exhaustFilter.type = 'bandpass';
    exhaustFilter.frequency.value = 140;
    exhaustFilter.Q.value = 1.2;

    // Slowly rise as spacecraft accelerates
    const exhaustFilterLFO = createLFO(ctx, 0.04, 20, exhaustFilter.frequency, 'triangle');

    exhaustNoise.connect(exhaustFilter);
    exhaustFilter.connect(sectorOut);

    // ── Layer 3: Cabin vibration (high-passed noise) ─────────────
    const cabinNoise = createNoiseGenerator(ctx, 'pink');
    const cabinFilter = ctx.createBiquadFilter();
    cabinFilter.type = 'highpass';
    cabinFilter.frequency.value = 1800;
    cabinFilter.Q.value = 0.5;
    const cabinGain = ctx.createGain();
    cabinGain.gain.value = 0;

    // Very gentle stereo movement to simulate vibration
    const cabinPanner = createAutoPanner(ctx, 0.8, 0.15);
    cabinNoise.connect(cabinFilter);
    cabinFilter.connect(cabinGain);
    cabinGain.connect(cabinPanner.panner);
    cabinPanner.connect(sectorOut);

    // ── One-shot helper ─────────────────────────────────────────
    function fireOneShot(t) {
      if (_stopped) return;
      _activeOneShots++;

      const type = Math.random();

      if (type < 0.45) {
        // Relay click — short bandpass noise burst
        const src = ctx.createBufferSource();
        const buf = ctx.createBuffer(1, ctx.sampleRate * 0.06, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 1200 + Math.random() * 800;
        filt.Q.value = 3;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.06, t + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);

        const pan = ctx.createStereoPanner();
        pan.pan.value = (Math.random() * 2 - 1) * 0.7;

        src.connect(filt);
        filt.connect(env);
        env.connect(pan);
        pan.connect(sectorOut);
        src.start(t);
        src.onended = () => {
          try { src.disconnect(); filt.disconnect(); env.disconnect(); pan.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else if (type < 0.80) {
        // Thruster burst — short low-freq noise swell
        const src = ctx.createBufferSource();
        const buf = ctx.createBuffer(1, ctx.sampleRate * 0.35, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 180 + Math.random() * 100;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.12, t + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);

        src.connect(filt);
        filt.connect(env);
        env.connect(sectorOut);
        src.start(t);
        src.onended = () => {
          try { src.disconnect(); filt.disconnect(); env.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else {
        // Navigation confirmation — short sine ping
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 880 + Math.random() * 440;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.04, t + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);

        osc.connect(env);
        env.connect(reverb);
        env.connect(sectorOut);
        osc.start(t);
        osc.stop(t + 0.28);
        osc.onended = () => {
          try { osc.disconnect(); env.disconnect(); } catch (_) {}
          _activeOneShots--;
        };
      }

      // Randomise next gap: 2.5 – 8 seconds
      _nextOneShotDelay = 2.5 + Math.random() * 5.5;
    }

    return {
      get activeOneShots() { return _activeOneShots; },
      get filterFrequency() { return thrusterFilter.frequency.value; },

      start() {
        if (_started || _stopped) return;
        _started = true;

        thrusterOscs.start();
        thrusterFilterLFO.start();
        exhaustNoise.start();
        exhaustFilterLFO.start();
        cabinNoise.start();
        cabinPanner.start();

        const now = ctx.currentTime;
        _lastOneShot = now;

        // Sector fade-in
        sectorOut.gain.cancelScheduledValues(now);
        sectorOut.gain.setValueAtTime(0, now);
        sectorOut.gain.linearRampToValueAtTime(1, now + 3.0);

        // Layer attacks — staggered for natural build
        applyAttack(thrusterOscs.gain.gain, now, 0.30, 2.5);
        applyAttack(exhaustNoise.gain.gain, now, 0.35, 4.0);
        applyAttack(cabinGain.gain,          now, 0.07, 5.0);
      },

      stop() {
        if (_stopped) return;
        _stopped = true;

        thrusterOscs.stop();
        thrusterFilterLFO.stop();
        exhaustNoise.stop();
        exhaustFilterLFO.stop();
        cabinNoise.stop();
        cabinPanner.stop();

        try { reverb.disconnect(); } catch (_) {}
        try { reverbSend.disconnect(); } catch (_) {}
        try { sectorOut.disconnect(); } catch (_) {}
      },

      reenter(t) {
        const now = t || ctx.currentTime;
        fireOneShot(now);
      },

      update(progress, delta, t) {
        if (!_started || _stopped) return;

        // Slowly increase propulsion gain as we pull away
        // Sector spans 0.10 → 0.35
        const localT = Math.max(0, Math.min(1, (progress - 0.10) / 0.25));

        thrusterFilter.frequency.setTargetAtTime(
          320 + localT * 180, t, 0.3
        );
        exhaustFilter.frequency.setTargetAtTime(
          140 + localT * 120, t, 0.3
        );
        cabinGain.gain.setTargetAtTime(
          0.04 + localT * 0.06, t, 0.5
        );

        // One-shot trigger
        if (t - _lastOneShot >= _nextOneShotDelay) {
          _lastOneShot = t;
          fireOneShot(t + 0.02); // tiny look-ahead
        }
      },
    };
  },
};
