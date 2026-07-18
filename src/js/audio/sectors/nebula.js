/**
 * src/js/audio/sectors/nebula.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Soundscape: Nebula
 * Feeling: Wonder, Curiosity, Vast and Ethereal
 *
 * The longest sector (0.730 → 0.900). Must never feel repetitive.
 * Built from four independently-evolving layers with slow random
 * modulation offsets to ensure every playthrough differs.
 * ════════════════════════════════════════════════════════════════
 */

import {
  createOscillatorLayer,
  createNoiseGenerator,
  createLFO,
  createAutoPanner,
  createReverb,
  createDelay,
  applyAttack,
} from '../synth.js';

export const nebulaDescriptor = {
  create(ctx, outputBus) {

    // ── Tracking ────────────────────────────────────────────────
    let _started = false;
    let _stopped = false;
    let _lastOneShot = 0;
    let _nextOneShotDelay = 4.0 + Math.random() * 4.0; // randomised first event
    let _activeOneShots = 0;

    // ── Master output ─────────────────────────────────────────────
    const sectorOut = ctx.createGain();
    sectorOut.gain.value = 0;
    sectorOut.connect(outputBus);

    // Long, warm reverb — the Nebula is vast
    const reverb = createReverb(ctx, 5.0, 1.2);
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.45;
    reverb.connect(reverbSend);
    reverbSend.connect(sectorOut);

    // ── Layer 1: Ambient Drone (Nebula gas clouds) ────────────────
    // Slow sine pads — multiple harmonics at different rates to avoid periodicity
    // Frequencies: root C3 (130.81), G3 (196), Eb4 (311.13)
    const droneRoot = createOscillatorLayer(ctx, 'sine', 130.81, 3, 3);
    const droneFifth = createOscillatorLayer(ctx, 'triangle', 196.0, 4, 2);
    const droneHigh = createOscillatorLayer(ctx, 'sine', 311.13, 6, 2);

    // Different LFO rates on each drone = never-repeating beat
    const droneLFO1 = createLFO(ctx, 0.031, 0.06, droneRoot.gain.gain,  'sine');
    const droneLFO2 = createLFO(ctx, 0.047, 0.04, droneFifth.gain.gain, 'sine');
    const droneLFO3 = createLFO(ctx, 0.019, 0.03, droneHigh.gain.gain,  'sine');

    // Gentle panning — very slow
    const dronePanner = createAutoPanner(ctx, 0.03, 0.35);
    droneRoot.connect(dronePanner.panner);
    droneFifth.connect(dronePanner.panner);
    droneHigh.connect(sectorOut); // slightly different routing for width
    dronePanner.connect(sectorOut);

    droneRoot.connect(reverbSend);
    droneFifth.connect(reverbSend);
    droneHigh.connect(reverbSend);

    // ── Layer 2: Gas Cloud Texture (pink noise with swept filter) ─
    const gasNoise = createNoiseGenerator(ctx, 'pink');
    const gasFilter = ctx.createBiquadFilter();
    gasFilter.type = 'bandpass';
    gasFilter.frequency.value = 600;
    gasFilter.Q.value = 0.6;
    const gasGain = ctx.createGain();
    gasGain.gain.value = 0;

    // Slow filter sweep — gas cloud swirling
    const gasFilterLFO = createLFO(ctx, 0.023, 350, gasFilter.frequency, 'sine');
    // Gain breathing
    const gasGainLFO = createLFO(ctx, 0.011, 0.03, gasGain.gain, 'sine');

    gasNoise.connect(gasFilter);
    gasFilter.connect(gasGain);
    gasGain.connect(sectorOut);
    gasGain.connect(reverbSend);

    // ── Layer 3: Crystalline High Shimmer ─────────────────────────
    // Very high sine voices with slight random detune — star-light shimmer
    const shimmerFreqs = [2093, 2637, 3136, 3520]; // C7, E7, G7, A7
    const shimmerOscs = shimmerFreqs.map(freq => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq + (Math.random() - 0.5) * 8;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(reverbSend); // shimmer lives mainly in reverb
      return { osc, gain };
    });

    // Each shimmer voice has a unique LFO so they don't all pulse together
    const shimmerLFOs = shimmerOscs.map((_, i) => {
      const lfoRate = 0.07 + i * 0.031 + Math.random() * 0.02;
      const lfoDepth = 0.012 + Math.random() * 0.01;
      return createLFO(ctx, lfoRate, lfoDepth, shimmerOscs[i].gain.gain, 'sine');
    });

    // ── Layer 4: Deep Space Filter (dust/micro-particles) ─────────
    const dustNoise = createNoiseGenerator(ctx, 'white');
    const dustFilter = ctx.createBiquadFilter();
    dustFilter.type = 'highpass';
    dustFilter.frequency.value = 8000;
    dustFilter.Q.value = 0.5;
    const dustGain = ctx.createGain();
    dustGain.gain.value = 0;

    // Very subtle — like walking through a snow globe
    dustNoise.connect(dustFilter);
    dustFilter.connect(dustGain);
    dustGain.connect(sectorOut);

    // ── Delay for shimmer trails ──────────────────────────────────
    const shimmerDelay = createDelay(ctx, 0.55, 0.28);
    reverbSend.connect(shimmerDelay.input);
    shimmerDelay.connect(sectorOut);

    // ── One-shot helper: nebula events ────────────────────────────
    // Rare, beautiful events — star formation flares, ion streams
    function fireOneShot(t) {
      if (_stopped) return;
      _activeOneShots++;

      const type = Math.random();

      if (type < 0.35) {
        // Ion stream sweep — rising sine chord
        const freqs = [261.63, 329.63, 392.0]; // C4, E4, G4
        freqs.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          const drift = (Math.random() - 0.5) * 6;
          osc.frequency.setValueAtTime(freq + drift, t + i * 0.12);

          const env = ctx.createGain();
          env.gain.setValueAtTime(0, t + i * 0.12);
          env.gain.linearRampToValueAtTime(0.04, t + i * 0.12 + 0.3);
          env.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 2.5);

          const pan = ctx.createStereoPanner();
          pan.pan.value = (Math.random() * 2 - 1) * 0.5;

          osc.connect(env); env.connect(pan);
          pan.connect(reverb); pan.connect(sectorOut);
          osc.start(t + i * 0.12);
          osc.stop(t + i * 0.12 + 2.8);
          osc.onended = () => {
            try { osc.disconnect(); env.disconnect(); pan.disconnect(); } catch (_) {}
            if (i === freqs.length - 1) _activeOneShots--;
          };
        });

      } else if (type < 0.65) {
        // Distant star pulse — filtered noise swell
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 200 + Math.random() * 400;
        filt.Q.value = 3;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.08, t + 0.4);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);

        src.connect(filt); filt.connect(env); env.connect(reverb); env.connect(sectorOut);
        src.start(t);
        src.onended = () => {
          try { src.disconnect(); filt.disconnect(); env.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else {
        // Crystal shimmer ping — single very high sine with long reverb
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 2093 + Math.random() * 1000;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.035, t + 0.01);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);

        osc.connect(env); env.connect(reverb);
        osc.start(t); osc.stop(t + 2.0);
        osc.onended = () => {
          try { osc.disconnect(); env.disconnect(); } catch (_) {}
          _activeOneShots--;
        };
      }

      // Nebula one-shots are rare and beautiful — 4 to 12 seconds apart
      _nextOneShotDelay = 4.0 + Math.random() * 8.0;
    }

    return {
      get activeOneShots() { return _activeOneShots; },
      get filterFrequency() { return gasFilter.frequency.value; },

      start() {
        if (_started || _stopped) return;
        _started = true;

        droneRoot.start();
        droneFifth.start();
        droneHigh.start();
        dronePanner.start();
        droneLFO1.start();
        droneLFO2.start();
        droneLFO3.start();
        gasNoise.start();
        gasFilterLFO.start();
        gasGainLFO.start();
        shimmerOscs.forEach(s => s.osc.start());
        shimmerLFOs.forEach(l => l.start());
        dustNoise.start();

        const now = ctx.currentTime;
        _lastOneShot = now;

        // Long graceful fade-in — the nebula reveals itself slowly
        sectorOut.gain.setValueAtTime(0, now);
        sectorOut.gain.linearRampToValueAtTime(1, now + 4.0);

        // Layer attacks — very long, atmospheric
        applyAttack(droneRoot.gain.gain,  now, 0.28, 5.0);
        applyAttack(droneFifth.gain.gain, now, 0.20, 6.5);
        applyAttack(droneHigh.gain.gain,  now, 0.14, 8.0);
        applyAttack(gasGain.gain,         now, 0.08, 4.0);
        shimmerOscs.forEach((s, i) => applyAttack(s.gain.gain, now, 0.015, 6.0 + i * 0.5));
        applyAttack(dustGain.gain,        now, 0.025, 5.0);
      },

      stop() {
        if (_stopped) return;
        _stopped = true;

        droneRoot.stop();
        droneFifth.stop();
        droneHigh.stop();
        dronePanner.stop();
        droneLFO1.stop();
        droneLFO2.stop();
        droneLFO3.stop();
        gasNoise.stop();
        gasFilterLFO.stop();
        gasGainLFO.stop();
        shimmerOscs.forEach(s => { try { s.osc.stop(); s.osc.disconnect(); s.gain.disconnect(); } catch (_) {} });
        shimmerLFOs.forEach(l => l.stop());
        dustNoise.stop();
        shimmerDelay.stop();

        try { reverb.disconnect(); reverbSend.disconnect(); sectorOut.disconnect(); } catch (_) {}
      },

      reenter(t) {
        const now = t || ctx.currentTime;
        fireOneShot(now);
      },

      update(progress, delta, t) {
        if (!_started || _stopped) return;

        // Sector 0.730 → 0.900
        const localT = Math.max(0, Math.min(1, (progress - 0.730) / 0.170));

        // Mid-nebula the gas gets denser (filter moves down slightly)
        const densityPeak = Math.sin(localT * Math.PI); // 0→1→0
        gasFilter.frequency.setTargetAtTime(600 + densityPeak * 200, t, 2.0);
        gasGain.gain.setTargetAtTime(0.08 + densityPeak * 0.05, t, 3.0);

        // Shimmer fades in mid-sector and fades as we approach Asteroid Belt
        const shimmerEnv = Math.sin(localT * Math.PI);
        shimmerOscs.forEach(s => {
          s.gain.gain.setTargetAtTime(0.015 * shimmerEnv, t, 2.0);
        });

        // One-shots
        if (t - _lastOneShot >= _nextOneShotDelay) {
          _lastOneShot = t;
          fireOneShot(t + 0.05);
        }
      },
    };
  },
};
