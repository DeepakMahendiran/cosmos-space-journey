/**
 * src/js/audio/sectors/warpExit.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Soundscape: Warp Exit
 * Feeling: Relief, Systems Stabilising, Calm Returning
 *
 * Begins with Warp remnants (filtered warp energy, FM decay)
 * and slowly crosses over to calm mechanical ambience.
 * Progress 0.650 → 0.730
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

export const warpExitDescriptor = {
  create(ctx, outputBus) {

    // ── Tracking ────────────────────────────────────────────────
    let _started = false;
    let _stopped = false;
    let _lastOneShot = 0;
    let _nextOneShotDelay = 1.5;
    let _activeOneShots = 0;
    let _localT = 0; // 0=warp entry → 1=fully settled

    // ── Master output ─────────────────────────────────────────────
    const sectorOut = ctx.createGain();
    sectorOut.gain.value = 0;
    sectorOut.connect(outputBus);

    // Bright, long reverb — echoes of warp space
    const reverb = createReverb(ctx, 3.0, 1.5);
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.35;
    reverb.connect(reverbSend);
    reverbSend.connect(sectorOut);

    // ── Layer 1: Warp Remnant (decaying warp energy) ─────────────
    // Detuned sawtooth echoes — energy still ringing out
    const remnantLayer = createOscillatorLayer(ctx, 'sawtooth', 110, 40, 4);
    const remnantFilter = ctx.createBiquadFilter();
    remnantFilter.type = 'lowpass';
    remnantFilter.frequency.value = 4000; // Start wide (still warpy), shrinks
    remnantFilter.Q.value = 1.2;
    remnantLayer.connect(remnantFilter);
    remnantFilter.connect(sectorOut);
    remnantFilter.connect(reverbSend);

    // Delay on remnant — classic echo of warp exit
    const remnantDelay = createDelay(ctx, 0.18, 0.45);
    remnantFilter.connect(remnantDelay.input);
    remnantDelay.connect(sectorOut);

    // ── Layer 2: FM Decay (plasma field winding down) ────────────
    const fmCarrier = ctx.createOscillator();
    fmCarrier.type = 'sine';
    fmCarrier.frequency.value = 55;

    const fmMod = ctx.createOscillator();
    fmMod.type = 'sine';
    fmMod.frequency.value = 55 * 3.5;

    const fmModGain = ctx.createGain();
    fmModGain.gain.value = 55; // starts high, drops to near 0

    const fmOut = ctx.createGain();
    fmOut.gain.value = 0;

    fmMod.connect(fmModGain);
    fmModGain.connect(fmCarrier.frequency);
    fmCarrier.connect(fmOut);
    fmOut.connect(sectorOut);

    // ── Layer 3: Settling Ambience (calm pads entering) ──────────
    // Simple warm sine pads — opposite of the warp chaos
    const calmPad = createOscillatorLayer(ctx, 'triangle', 130.81, 5, 2);
    const calmPanner = createAutoPanner(ctx, 0.04, 0.25);
    calmPad.connect(calmPanner.panner);
    calmPanner.connect(sectorOut);
    calmPanner.connect(reverbSend);

    // ── Layer 4: Mechanical / Ventilation Ambience ────────────────
    // Gentle highpass-filtered pink noise — ventilation hiss
    const ventNoise = createNoiseGenerator(ctx, 'pink');
    const ventFilter = ctx.createBiquadFilter();
    ventFilter.type = 'bandpass';
    ventFilter.frequency.value = 2400;
    ventFilter.Q.value = 0.8;
    const ventGain = ctx.createGain();
    ventGain.gain.value = 0;
    ventNoise.connect(ventFilter);
    ventFilter.connect(ventGain);
    ventGain.connect(sectorOut);

    // Very slow LFO on vent gain — gentle breathing
    const ventLFO = createLFO(ctx, 0.06, 0.015, ventGain.gain, 'sine');

    // ── One-shot helper: servo clicks and electrical settling ─────
    function fireOneShot(t) {
      if (_stopped) return;
      _activeOneShots++;

      const type = Math.random();

      if (type < 0.40) {
        // Servo click — very short transient (filtered noise)
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.04), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 2000 + Math.random() * 1500;
        filt.Q.value = 4;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.05 * (1 - _localT * 0.5), t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);

        const pan = ctx.createStereoPanner();
        pan.pan.value = (Math.random() * 2 - 1) * 0.6;

        src.connect(filt); filt.connect(env); env.connect(pan); pan.connect(sectorOut);
        src.start(t);
        src.onended = () => {
          try { src.disconnect(); filt.disconnect(); env.disconnect(); pan.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else if (type < 0.72) {
        // Soft electrical hiss — brief noise sweep
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.value = 3000 + Math.random() * 2000;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.04, t + 0.03);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);

        src.connect(filt); filt.connect(env); env.connect(reverbSend); env.connect(sectorOut);
        src.start(t);
        src.onended = () => {
          try { src.disconnect(); filt.disconnect(); env.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else {
        // Metallic ping — settling hull resonance
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 440 + Math.random() * 600;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.03, t + 0.005);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);

        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 2 - 1;

        osc.connect(env); env.connect(pan); pan.connect(reverb); pan.connect(sectorOut);
        osc.start(t); osc.stop(t + 0.65);
        osc.onended = () => {
          try { osc.disconnect(); env.disconnect(); pan.disconnect(); } catch (_) {}
          _activeOneShots--;
        };
      }

      // One-shots space out as things settle (1.5s → 3.5s)
      _nextOneShotDelay = 1.5 + _localT * 2.0 + Math.random() * 1.5;
    }

    return {
      get activeOneShots() { return _activeOneShots; },
      get filterFrequency() { return remnantFilter.frequency.value; },

      start() {
        if (_started || _stopped) return;
        _started = true;

        remnantLayer.start();
        fmCarrier.start();
        fmMod.start();
        calmPad.start();
        calmPanner.start();
        ventNoise.start();
        ventLFO.start();

        const now = ctx.currentTime;
        _lastOneShot = now;

        sectorOut.gain.setValueAtTime(0, now);
        sectorOut.gain.linearRampToValueAtTime(1, now + 1.0);

        // Warp remnants enter hot, calm pads start silent
        applyAttack(remnantLayer.gain.gain, now, 0.30, 0.5);
        applyAttack(fmOut.gain,             now, 0.18, 0.8);
        applyAttack(calmPad.gain.gain,      now, 0.0001, 0.5); // will open in update()
        applyAttack(ventGain.gain,          now, 0.0001, 1.0);
      },

      stop() {
        if (_stopped) return;
        _stopped = true;

        remnantLayer.stop();
        try { fmCarrier.stop(); fmMod.stop(); } catch (_) {}
        calmPad.stop();
        calmPanner.stop();
        ventNoise.stop();
        ventLFO.stop();
        remnantDelay.stop();
        try { reverb.disconnect(); reverbSend.disconnect(); sectorOut.disconnect(); } catch (_) {}
      },

      reenter(t) {
        const now = t || ctx.currentTime;
        fireOneShot(now);
      },

      update(progress, delta, t) {
        if (!_started || _stopped) return;

        // Sector 0.65 → 0.73, _localT 0→1
        _localT = Math.max(0, Math.min(1, (progress - 0.650) / 0.080));

        // Warp remnants fade: filter closes, FM index drops, gain falls
        remnantFilter.frequency.setTargetAtTime(4000 - _localT * 3600, t, 0.5);
        fmModGain.gain.setTargetAtTime(55 - _localT * 54, t, 0.8);   // → ~1
        remnantLayer.gain.gain.setTargetAtTime(0.30 - _localT * 0.28, t, 0.6);
        fmOut.gain.setTargetAtTime(0.18 - _localT * 0.17, t, 0.8);

        // Calm pads slowly open
        calmPad.gain.gain.setTargetAtTime(_localT * 0.22, t, 0.8);
        ventGain.gain.setTargetAtTime(_localT * 0.06, t, 1.0);

        // One-shots
        if (t - _lastOneShot >= _nextOneShotDelay) {
          _lastOneShot = t;
          fireOneShot(t + 0.01);
        }
      },
    };
  },
};
