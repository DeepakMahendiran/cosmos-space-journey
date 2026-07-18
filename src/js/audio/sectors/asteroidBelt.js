/**
 * src/js/audio/sectors/asteroidBelt.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Soundscape: Asteroid Belt
 * Feeling: Tension, Cautious Navigation, Gravel in Space
 *
 * Transitions from Nebula wonder to focused alertness.
 * Debris impacts, rock tumbling, proximity drones.
 * Progress 0.900 → 0.950
 * ════════════════════════════════════════════════════════════════
 */

import {
  createOscillatorLayer,
  createNoiseGenerator,
  createLFO,
  createReverb,
  applyAttack,
} from '../synth.js';

export const asteroidBeltDescriptor = {
  create(ctx, outputBus) {

    // ── Tracking ────────────────────────────────────────────────
    let _started = false;
    let _stopped = false;
    let _lastOneShot = 0;
    let _nextOneShotDelay = 0.8 + Math.random() * 1.2;
    let _activeOneShots = 0;

    // ── Master output ─────────────────────────────────────────────
    const sectorOut = ctx.createGain();
    sectorOut.gain.value = 0;
    sectorOut.connect(outputBus);

    // Shorter reverb — rocks are hard surfaces, not gas
    const reverb = createReverb(ctx, 1.2, 3.0);
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.20;
    reverb.connect(reverbSend);
    reverbSend.connect(sectorOut);

    // ── Layer 1: Proximity Drone (asteroid field radar) ───────────
    // Narrow band hum at low-mid frequencies — navigational tension
    const proximityDrone = createOscillatorLayer(ctx, 'triangle', 87.31, 6, 3); // F2
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'bandpass';
    droneFilter.frequency.value = 200;
    droneFilter.Q.value = 3.0;
    proximityDrone.connect(droneFilter);
    droneFilter.connect(sectorOut);

    // Pulse the drone slightly — radar ping feel
    const dronePulseLFO = createLFO(ctx, 0.4, 0.06, proximityDrone.gain.gain, 'sine');

    // ── Layer 2: Rock / Gravel Texture ───────────────────────────
    // Brown noise lowpass — the feel of rock mass around you
    const debrisNoise = createNoiseGenerator(ctx, 'brown');
    const debrisFilter = ctx.createBiquadFilter();
    debrisFilter.type = 'lowpass';
    debrisFilter.frequency.value = 300;
    debrisFilter.Q.value = 0.8;
    const debrisGain = ctx.createGain();
    debrisGain.gain.value = 0;

    // Slowly varied filter — rocks at different distances
    const debrisLFO = createLFO(ctx, 0.08, 60, debrisFilter.frequency, 'sine');

    debrisNoise.connect(debrisFilter);
    debrisFilter.connect(debrisGain);
    debrisGain.connect(sectorOut);

    // ── Layer 3: Microparticle Hiss (dust and pebble stream) ──────
    const dustNoise = createNoiseGenerator(ctx, 'pink');
    const dustFilter = ctx.createBiquadFilter();
    dustFilter.type = 'bandpass';
    dustFilter.frequency.value = 3000;
    dustFilter.Q.value = 1.2;
    const dustGain = ctx.createGain();
    dustGain.gain.value = 0;

    const dustLFO = createLFO(ctx, 0.17, 600, dustFilter.frequency, 'triangle');

    dustNoise.connect(dustFilter);
    dustFilter.connect(dustGain);
    dustGain.connect(sectorOut);

    // ── One-shot: Rock impacts and proximity alerts ────────────────
    function fireOneShot(t) {
      if (_stopped) return;
      _activeOneShots++;

      const type = Math.random();

      if (type < 0.45) {
        // Rock impact — low thud with short pitch drop
        const impactFreq = 80 + Math.random() * 60;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(impactFreq, t);
        osc.frequency.exponentialRampToValueAtTime(impactFreq * 0.25, t + 0.15);

        // Impact noise burst (body of the hit)
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.12), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = buf;
        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'lowpass';
        noiseFilter.frequency.value = 400 + Math.random() * 300;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.14 + Math.random() * 0.06, t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

        const noiseEnv = ctx.createGain();
        noiseEnv.gain.setValueAtTime(0.08, t);
        noiseEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 2 - 1;

        osc.connect(env); env.connect(pan);
        noiseSrc.connect(noiseFilter); noiseFilter.connect(noiseEnv); noiseEnv.connect(pan);
        pan.connect(reverbSend); pan.connect(sectorOut);

        osc.start(t); osc.stop(t + 0.20);
        noiseSrc.start(t);

        noiseSrc.onended = () => {
          try {
            osc.disconnect(); env.disconnect();
            noiseSrc.disconnect(); noiseFilter.disconnect(); noiseEnv.disconnect();
            pan.disconnect();
          } catch (_) {}
          _activeOneShots--;
        };

      } else if (type < 0.72) {
        // Scrape — extended bandpass noise (rock grazing hull)
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * (0.3 + Math.random() * 0.4)), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 500 + Math.random() * 600;
        filt.Q.value = 2.5;

        const env = ctx.createGain();
        const dur = buf.duration;
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.07, t + 0.05);
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 2 - 1;

        src.connect(filt); filt.connect(env); env.connect(pan);
        pan.connect(reverbSend); pan.connect(sectorOut);
        src.start(t);
        src.onended = () => {
          try { src.disconnect(); filt.disconnect(); env.disconnect(); pan.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else {
        // Proximity alert ping — quick sine tap
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 1200 + Math.random() * 400;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.04, t + 0.01);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);

        osc.connect(env); env.connect(reverb); env.connect(sectorOut);
        osc.start(t); osc.stop(t + 0.22);
        osc.onended = () => {
          try { osc.disconnect(); env.disconnect(); } catch (_) {}
          _activeOneShots--;
        };
      }

      // Impacts: 0.6s – 2.5s apart (varies with field density)
      _nextOneShotDelay = 0.6 + Math.random() * 1.9;
    }

    return {
      get activeOneShots() { return _activeOneShots; },
      get filterFrequency() { return droneFilter.frequency.value; },

      start() {
        if (_started || _stopped) return;
        _started = true;

        proximityDrone.start();
        dronePulseLFO.start();
        debrisNoise.start();
        debrisLFO.start();
        dustNoise.start();
        dustLFO.start();

        const now = ctx.currentTime;
        _lastOneShot = now;

        sectorOut.gain.setValueAtTime(0, now);
        sectorOut.gain.linearRampToValueAtTime(1, now + 2.0);

        applyAttack(proximityDrone.gain.gain, now, 0.18, 2.0);
        applyAttack(debrisGain.gain,          now, 0.25, 3.0);
        applyAttack(dustGain.gain,            now, 0.06, 2.5);
      },

      stop() {
        if (_stopped) return;
        _stopped = true;

        proximityDrone.stop();
        dronePulseLFO.stop();
        debrisNoise.stop();
        debrisLFO.stop();
        dustNoise.stop();
        dustLFO.stop();
        try { reverb.disconnect(); reverbSend.disconnect(); sectorOut.disconnect(); } catch (_) {}
      },

      reenter(t) {
        const now = t || ctx.currentTime;
        fireOneShot(now);
      },

      update(progress, delta, t) {
        if (!_started || _stopped) return;

        // Sector 0.900 → 0.950
        const localT = Math.max(0, Math.min(1, (progress - 0.900) / 0.050));

        // Debris gets heavier toward the belt's centre, then thins
        const density = Math.sin(localT * Math.PI);
        debrisGain.gain.setTargetAtTime(0.25 + density * 0.15, t, 0.5);
        dustGain.gain.setTargetAtTime(0.06 + density * 0.04, t, 0.5);

        // One-shots
        if (t - _lastOneShot >= _nextOneShotDelay) {
          _lastOneShot = t;
          fireOneShot(t + 0.01);
        }
      },
    };
  },
};
