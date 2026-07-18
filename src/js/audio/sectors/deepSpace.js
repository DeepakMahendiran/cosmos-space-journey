/**
 * src/js/audio/sectors/deepSpace.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Soundscape: Deep Space
 * Feeling: Isolation, Unknown, the Edge of Everything
 *
 * The quietest, most sparse sector. Audio approaches near-silence
 * so that the Black Hole's arrival feels genuinely overwhelming.
 *
 * Design principle: what you DON'T hear is the soundscape.
 * Silence is used deliberately as a compositional element.
 *
 * Progress 0.950 → 0.976
 * ════════════════════════════════════════════════════════════════
 */

import {
  createOscillatorLayer,
  createNoiseGenerator,
  createLFO,
  createReverb,
  applyAttack,
} from '../synth.js';

export const deepSpaceDescriptor = {
  create(ctx, outputBus) {

    // ── Tracking ────────────────────────────────────────────────
    let _started = false;
    let _stopped = false;
    let _lastOneShot = 0;
    let _nextOneShotDelay = 6.0 + Math.random() * 8.0; // very infrequent
    let _activeOneShots = 0;

    // ── Master output ─────────────────────────────────────────────
    const sectorOut = ctx.createGain();
    sectorOut.gain.value = 0;
    sectorOut.connect(outputBus);

    // Very long, diffuse reverb — the void has no walls
    const reverb = createReverb(ctx, 6.0, 0.8); // slow decay → longer tail
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.55; // mostly wet
    reverb.connect(reverbSend);
    reverbSend.connect(sectorOut);

    // ── Layer 1: Void Drone (barely-audible fundamental) ──────────
    // Extremely quiet, near-infrasonic — more felt than heard
    // A0 = 27.5 Hz and its octave A1 = 55 Hz
    const voidDrone = createOscillatorLayer(ctx, 'sine', 27.5, 2, 2);
    const voidOctave = createOscillatorLayer(ctx, 'sine', 55.0, 1, 2);

    // Extremely slow gain breathing — 45-second period
    const voidBreathLFO1 = createLFO(ctx, 1 / 45, 0.025, voidDrone.gain.gain,   'sine');
    const voidBreathLFO2 = createLFO(ctx, 1 / 67, 0.018, voidOctave.gain.gain,  'sine');

    voidDrone.connect(reverbSend);
    voidOctave.connect(reverbSend);

    // ── Layer 2: Cosmic Background Noise (space is not silent) ────
    // Very faint pink noise — the cosmic microwave background, reinterpreted
    const cosmicNoise = createNoiseGenerator(ctx, 'pink');
    const cosmicFilter = ctx.createBiquadFilter();
    cosmicFilter.type = 'lowpass';
    cosmicFilter.frequency.value = 180; // only sub-frequencies, barely perceptible
    const cosmicGain = ctx.createGain();
    cosmicGain.gain.value = 0;

    // Imperceptibly slow filter drift
    const cosmicFilterLFO = createLFO(ctx, 1 / 90, 30, cosmicFilter.frequency, 'sine');

    cosmicNoise.connect(cosmicFilter);
    cosmicFilter.connect(cosmicGain);
    cosmicGain.connect(sectorOut);

    // ── Layer 3: Radio Interference (occasional, subtle) ──────────
    // Very faint high-frequency noise — ghost signals from the universe
    const radioNoise = createNoiseGenerator(ctx, 'white');
    const radioFilter = ctx.createBiquadFilter();
    radioFilter.type = 'bandpass';
    radioFilter.frequency.value = 6000;
    radioFilter.Q.value = 8; // narrow band — tuned static
    const radioGain = ctx.createGain();
    radioGain.gain.value = 0;

    // Slow, irregular LFO on radio gain — signal fading in and out
    const radioLFO = createLFO(ctx, 1 / 23, 0.008, radioGain.gain, 'sine');

    radioNoise.connect(radioFilter);
    radioFilter.connect(radioGain);
    radioGain.connect(sectorOut);

    // ── Layer 4: Stellar Wind (ultra-faint broadband texture) ──────
    const windNoise = createNoiseGenerator(ctx, 'brown');
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'highpass';
    windFilter.frequency.value = 80;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;

    windNoise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(reverbSend);

    // ── One-shot: rare, haunting events ──────────────────────────
    // These should feel like they come from nowhere and mean nothing
    function fireOneShot(t) {
      if (_stopped) return;
      _activeOneShots++;

      const type = Math.random();

      if (type < 0.30) {
        // Distant signal — a single faint sine tone, like a pulsar echo
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        // Slightly detuned from harmonic — feels "wrong", otherworldly
        osc.frequency.value = 220 * (1 + (Math.random() - 0.5) * 0.04);

        const env = ctx.createGain();
        const totalDur = 3.0 + Math.random() * 2.0;
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.018, t + totalDur * 0.3);
        env.gain.linearRampToValueAtTime(0, t + totalDur);

        const pan = ctx.createStereoPanner();
        pan.pan.value = (Math.random() * 2 - 1) * 0.8;

        osc.connect(env); env.connect(pan); pan.connect(reverb);
        osc.start(t); osc.stop(t + totalDur + 0.1);
        osc.onended = () => {
          try { osc.disconnect(); env.disconnect(); pan.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else if (type < 0.60) {
        // Static burst — short radio noise, as if something tried to transmit
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * (0.08 + Math.random() * 0.15)), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 3000 + Math.random() * 4000;
        filt.Q.value = 5;

        const env = ctx.createGain();
        const dur = buf.duration;
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.022, t + 0.02);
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
        // Gravitational creak — very low, short, ominous
        // Hints at the Black Hole pulling on the ship's hull
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        const startFreq = 35 + Math.random() * 20;
        osc.frequency.setValueAtTime(startFreq, t);
        osc.frequency.linearRampToValueAtTime(startFreq * 0.6, t + 0.8);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.06, t + 0.1);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);

        osc.connect(env); env.connect(sectorOut); env.connect(reverbSend);
        osc.start(t); osc.stop(t + 1.0);
        osc.onended = () => {
          try { osc.disconnect(); env.disconnect(); } catch (_) {}
          _activeOneShots--;
        };
      }

      // Deep Space events: 6 – 18 seconds apart — silence is the point
      _nextOneShotDelay = 6.0 + Math.random() * 12.0;
    }

    return {
      get activeOneShots() { return _activeOneShots; },
      get filterFrequency() { return cosmicFilter.frequency.value; },

      start() {
        if (_started || _stopped) return;
        _started = true;

        voidDrone.start();
        voidOctave.start();
        voidBreathLFO1.start();
        voidBreathLFO2.start();
        cosmicNoise.start();
        cosmicFilterLFO.start();
        radioNoise.start();
        radioLFO.start();
        windNoise.start();

        const now = ctx.currentTime;
        _lastOneShot = now;

        // Deep Space fades in very slowly — arrival feels like sinking
        sectorOut.gain.setValueAtTime(0, now);
        sectorOut.gain.linearRampToValueAtTime(1, now + 5.0);

        // All layers start whisper-quiet
        applyAttack(voidDrone.gain.gain,  now, 0.06, 6.0);
        applyAttack(voidOctave.gain.gain, now, 0.04, 8.0);
        applyAttack(cosmicGain.gain,      now, 0.04, 5.0);
        applyAttack(radioGain.gain,       now, 0.010, 4.0);
        applyAttack(windGain.gain,        now, 0.015, 5.5);
      },

      stop() {
        if (_stopped) return;
        _stopped = true;

        voidDrone.stop();
        voidOctave.stop();
        voidBreathLFO1.stop();
        voidBreathLFO2.stop();
        cosmicNoise.stop();
        cosmicFilterLFO.stop();
        radioNoise.stop();
        radioLFO.stop();
        windNoise.stop();

        try { reverb.disconnect(); reverbSend.disconnect(); sectorOut.disconnect(); } catch (_) {}
      },

      reenter(t) {
        const now = t || ctx.currentTime;
        fireOneShot(now);
      },

      update(progress, delta, t) {
        if (!_started || _stopped) return;

        // Sector 0.950 → 0.976 — approach to Black Hole
        const localT = Math.max(0, Math.min(1, (progress - 0.950) / 0.026));

        // As we approach the Black Hole, the sector gets quieter
        // (Black Hole will then dramatically re-enter with sub-bass)
        // Pull all layers toward silence — the last silence before the event horizon
        const silence = 1.0 - localT * 0.65;

        voidDrone.gain.gain.setTargetAtTime(0.06 * silence, t, 2.0);
        voidOctave.gain.gain.setTargetAtTime(0.04 * silence, t, 2.0);
        cosmicGain.gain.setTargetAtTime(0.04 * silence, t, 3.0);
        radioGain.gain.setTargetAtTime(0.010 * silence, t, 3.0);
        windGain.gain.setTargetAtTime(0.015 * silence, t, 2.5);

        // One-shots become even rarer as silence takes over
        const adjustedDelay = _nextOneShotDelay * (1 + localT * 1.5);
        if (t - _lastOneShot >= adjustedDelay) {
          _lastOneShot = t;
          fireOneShot(t + 0.05);
        }
      },
    };
  },
};
