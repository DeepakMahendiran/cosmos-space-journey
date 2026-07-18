/**
 * src/js/audio/sectors/warpCorridor.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Soundscape: Warp Corridor
 * Feeling: Incredible speed, Controlled chaos, Space-time distortion
 *
 * This is the loudest, most layered section of the journey.
 * FM synthesis, chorus, delay, and swept noise combine for
 * a sense of overwhelming but controlled velocity.
 * ════════════════════════════════════════════════════════════════
 */

import {
  createOscillatorLayer,
  createNoiseGenerator,
  createLFO,
  createAutoPanner,
  createDelay,
  createReverb,
  applyAttack,
} from '../synth.js';

export const warpCorridorDescriptor = {
  create(ctx, outputBus) {

    // ── Tracking ────────────────────────────────────────────────
    let _started = false;
    let _stopped = false;
    let _lastOneShot = 0;
    let _nextOneShotDelay = 1.2;
    let _activeOneShots = 0;

    // ── Master output ─────────────────────────────────────────────
    const sectorOut = ctx.createGain();
    sectorOut.gain.value = 0;
    sectorOut.connect(outputBus);

    // Bright reverb for spaciousness
    const reverb = createReverb(ctx, 2.5, 1.8);
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.28;
    reverb.connect(reverbSend);
    reverbSend.connect(sectorOut);

    // ── Layer 1: Wide detuned warp synth ─────────────────────────
    // Sawtooth at 110 Hz (A2), wide detune spread = warp smear
    const warpLayer = createOscillatorLayer(ctx, 'sawtooth', 110, 35, 5);
    const warpFilter = ctx.createBiquadFilter();
    warpFilter.type = 'lowpass';
    warpFilter.frequency.value = 2000;
    warpFilter.Q.value = 0.7;
    const warpPanner = createAutoPanner(ctx, 0.6, 0.65); // fast stereo sweep

    warpLayer.connect(warpFilter);
    warpFilter.connect(warpPanner.panner);
    warpPanner.connect(sectorOut);
    warpFilter.connect(reverbSend);

    // ── Layer 2: FM carrier + modulator (distortion effect) ──────
    // Carrier: 55 Hz sine; Modulator at ratio 3.5 × carrier
    const fmCarrier = ctx.createOscillator();
    fmCarrier.type = 'sine';
    fmCarrier.frequency.value = 55;

    const fmModulator = ctx.createOscillator();
    fmModulator.type = 'sine';
    fmModulator.frequency.value = 55 * 3.5;

    const fmModGain = ctx.createGain();
    fmModGain.gain.value = 60; // FM index — larger = more distortion

    const fmOut = ctx.createGain();
    fmOut.gain.value = 0;

    fmModulator.connect(fmModGain);
    fmModGain.connect(fmCarrier.frequency); // modulate frequency
    fmCarrier.connect(fmOut);
    fmOut.connect(sectorOut);

    // ── Layer 3: Deep sub-bass anchor ────────────────────────────
    const subBass = createOscillatorLayer(ctx, 'triangle', 27.5, 4, 2); // A0
    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 120;
    subBass.connect(subFilter);
    subFilter.connect(sectorOut);

    // ── Layer 4: Chorus (modulated delay for width) ──────────────
    // Classic chorus: dry + 2 offset delay taps with slow LFO modulation
    const chorusDelay1 = ctx.createDelay(0.05);
    const chorusDelay2 = ctx.createDelay(0.05);
    chorusDelay1.delayTime.value = 0.020;
    chorusDelay2.delayTime.value = 0.028;

    const chorusLFO1 = ctx.createOscillator();
    const chorusLFO2 = ctx.createOscillator();
    chorusLFO1.type = 'sine';
    chorusLFO2.type = 'sine';
    chorusLFO1.frequency.value = 0.35;
    chorusLFO2.frequency.value = 0.47;

    const chorusLFOGain1 = ctx.createGain();
    const chorusLFOGain2 = ctx.createGain();
    chorusLFOGain1.gain.value = 0.008;
    chorusLFOGain2.gain.value = 0.010;

    chorusLFO1.connect(chorusLFOGain1);
    chorusLFO2.connect(chorusLFOGain2);
    chorusLFOGain1.connect(chorusDelay1.delayTime);
    chorusLFOGain2.connect(chorusDelay2.delayTime);

    const chorusPanL = ctx.createStereoPanner();
    const chorusPanR = ctx.createStereoPanner();
    chorusPanL.pan.value = -0.7;
    chorusPanR.pan.value = 0.7;

    const chorusOut = ctx.createGain();
    chorusOut.gain.value = 0;

    warpFilter.connect(chorusDelay1);
    warpFilter.connect(chorusDelay2);
    chorusDelay1.connect(chorusPanL);
    chorusDelay2.connect(chorusPanR);
    chorusPanL.connect(chorusOut);
    chorusPanR.connect(chorusOut);
    chorusOut.connect(sectorOut);

    // ── Layer 5: Broadband whoosh noise (swept bandpass) ─────────
    const whooshNoise = createNoiseGenerator(ctx, 'white');
    const whooshFilter = ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.frequency.value = 800;
    whooshFilter.Q.value = 0.5;

    // Fast sweep on the whoosh filter center
    const whooshLFO = createLFO(ctx, 1.8, 900, whooshFilter.frequency, 'sine');
    whooshNoise.connect(whooshFilter);
    whooshFilter.connect(sectorOut);

    // ── Delay echo on warp layer ─────────────────────────────────
    const warpDelay = createDelay(ctx, 0.22, 0.35);
    warpFilter.connect(warpDelay.input);
    warpDelay.connect(sectorOut);

    // ── One-shot helper ─────────────────────────────────────────
    function fireOneShot(t) {
      if (_stopped) return;
      _activeOneShots++;

      const type = Math.random();

      if (type < 0.35) {
        // Energy surge — fast sine sweep up
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const sweepStart = 80 + Math.random() * 200;
        osc.frequency.setValueAtTime(sweepStart, t);
        osc.frequency.exponentialRampToValueAtTime(sweepStart * 8, t + 0.4);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.10, t + 0.05);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);

        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 2 - 1;

        osc.connect(env); env.connect(pan); pan.connect(sectorOut);
        osc.start(t); osc.stop(t + 0.42);
        osc.onended = () => {
          try { osc.disconnect(); env.disconnect(); pan.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else if (type < 0.68) {
        // Space distortion pulse — noise burst + pitched tone
        const buf = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 400 + Math.random() * 1200;
        filt.Q.value = 2 + Math.random() * 3;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.14, t + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);

        src.connect(filt); filt.connect(env); env.connect(sectorOut); env.connect(reverbSend);
        src.start(t);
        src.onended = () => {
          try { src.disconnect(); filt.disconnect(); env.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else {
        // High-frequency warp crackle — very short, textural
        const buf = ctx.createBuffer(1, ctx.sampleRate * 0.06, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.value = 5000 + Math.random() * 5000;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.12, t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);

        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 2 - 1;

        src.connect(filt); filt.connect(env); env.connect(pan); pan.connect(sectorOut);
        src.start(t);
        src.onended = () => {
          try { src.disconnect(); filt.disconnect(); env.disconnect(); pan.disconnect(); } catch (_) {}
          _activeOneShots--;
        };
      }

      // Warp one-shots: 0.5 – 2.5 s gap
      _nextOneShotDelay = 0.5 + Math.random() * 2.0;
    }

    return {
      get activeOneShots() { return _activeOneShots; },
      get filterFrequency() { return warpFilter.frequency.value; },

      start() {
        if (_started || _stopped) return;
        _started = true;

        warpLayer.start();
        warpPanner.start();
        fmCarrier.start();
        fmModulator.start();
        subBass.start();
        chorusLFO1.start();
        chorusLFO2.start();
        whooshNoise.start();
        whooshLFO.start();

        const now = ctx.currentTime;
        _lastOneShot = now;

        // Sector master fade-in (slightly faster — warp is punchy)
        sectorOut.gain.setValueAtTime(0, now);
        sectorOut.gain.linearRampToValueAtTime(1, now + 1.5);

        // Staggered layer attacks
        applyAttack(warpLayer.gain.gain,  now, 0.35, 1.8);
        applyAttack(fmOut.gain,           now, 0.20, 2.5);
        applyAttack(subBass.gain.gain,    now, 0.28, 2.0);
        applyAttack(chorusOut.gain,       now, 0.18, 3.0);
        applyAttack(whooshNoise.gain.gain,now, 0.15, 2.2);
      },

      stop() {
        if (_stopped) return;
        _stopped = true;

        warpLayer.stop();
        warpPanner.stop();
        try { fmCarrier.stop(); } catch (_) {}
        try { fmModulator.stop(); } catch (_) {}
        subBass.stop();
        try { chorusLFO1.stop(); chorusLFO2.stop(); } catch (_) {}
        whooshNoise.stop();
        whooshLFO.stop();
        warpDelay.stop();

        try {
          // Main buses
          reverb.disconnect(); reverbSend.disconnect();
          fmOut.disconnect(); fmModGain.disconnect();
          chorusOut.disconnect();
          // Chorus chain
          chorusDelay1.disconnect(); chorusDelay2.disconnect();
          chorusPanL.disconnect();   chorusPanR.disconnect();
          chorusLFOGain1.disconnect(); chorusLFOGain2.disconnect();
          // Filter & sub
          warpFilter.disconnect();
          subFilter.disconnect();
          whooshFilter.disconnect();
          sectorOut.disconnect();
        } catch (_) {}
      },

      reenter(t) {
        const now = t || ctx.currentTime;
        fireOneShot(now);
      },

      update(progress, delta, t) {
        if (!_started || _stopped) return;

        // Warp filter slowly opens, letting more harmonics through
        // Sector spans 0.44 → 0.65
        const localT = Math.max(0, Math.min(1, (progress - 0.44) / 0.21));

        warpFilter.frequency.setTargetAtTime(2000 + localT * 6000, t, 0.5);
        fmModGain.gain.setTargetAtTime(60 + localT * 80, t, 1.0); // FM index grows

        // Increase chorus speed for more smearing
        chorusLFO1.frequency.setTargetAtTime(0.35 + localT * 0.8, t, 1.0);
        chorusLFO2.frequency.setTargetAtTime(0.47 + localT * 1.0, t, 1.0);

        // One-shots
        if (t - _lastOneShot >= _nextOneShotDelay) {
          _lastOneShot = t;
          fireOneShot(t + 0.01);
        }
      },
    };
  },
};
