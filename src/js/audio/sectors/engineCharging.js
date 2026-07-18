/**
 * src/js/audio/sectors/engineCharging.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Soundscape: Engine Charging
 * Feeling: Tension, Massive energy building, Controlled power
 *
 * The sound continuously evolves — never static.
 * Pitch, harmonics, filter cutoff, and LFO depth all rise with
 * chargeIntensity (derived from scroll progress in this sector).
 * ════════════════════════════════════════════════════════════════
 */

import {
  createOscillatorLayer,
  createNoiseGenerator,
  createLFO,
  createReverb,
  applyAttack,
} from '../synth.js';

export const engineChargingDescriptor = {
  create(ctx, outputBus) {

    // ── Tracking ────────────────────────────────────────────────
    let _started = false;
    let _stopped = false;
    let _lastOneShot = 0;
    let _nextOneShotDelay = 1.8;
    let _activeOneShots = 0;
    let _chargeIntensity = 0;

    // ── Master output ────────────────────────────────────────────
    const sectorOut = ctx.createGain();
    sectorOut.gain.value = 0;
    sectorOut.connect(outputBus);

    // Metallic reverb — resonant chamber feel
    const reverb = createReverb(ctx, 2.0, 2.5);
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.22;
    reverb.connect(reverbSend);
    reverbSend.connect(sectorOut);

    // ── Layer 1: Base capacitor hum (harmonic stack) ─────────────
    // Fundamental at 80 Hz, will rise to ~160 Hz as charge builds
    const BASE_FREQ = 80;
    const humBase  = createOscillatorLayer(ctx, 'sawtooth', BASE_FREQ, 8, 3);
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 400;   // opens as charge rises
    humFilter.Q.value = 1.5;
    humBase.connect(humFilter);
    humFilter.connect(sectorOut);
    humFilter.connect(reverbSend);

    // ── Layer 2: Plasma resonance (high harmonic layer) ──────────
    const plasmaBase = createOscillatorLayer(ctx, 'square', BASE_FREQ * 3, 14, 4);
    const plasmaFilter = ctx.createBiquadFilter();
    plasmaFilter.type = 'bandpass';
    plasmaFilter.frequency.value = 600;
    plasmaFilter.Q.value = 4.0;        // narrow, ringing band
    plasmaBase.connect(plasmaFilter);
    plasmaFilter.connect(sectorOut);
    plasmaFilter.connect(reverbSend);

    // ── Layer 3: Electrical buzz (white noise + rising HPF) ──────
    const electricNoise = createNoiseGenerator(ctx, 'white');
    const electricFilter = ctx.createBiquadFilter();
    electricFilter.type = 'highpass';
    electricFilter.frequency.value = 3000;
    electricNoise.connect(electricFilter);
    electricFilter.connect(sectorOut);

    // ── Layer 4: Low-frequency vibration ────────────────────────
    const vibrationOsc = createOscillatorLayer(ctx, 'triangle', 40, 4, 2);
    vibrationOsc.connect(sectorOut);

    // ── Modulation LFOs ─────────────────────────────────────────
    // Pitch wobble on the base hum — depth increases with charge
    const pitchLFO    = ctx.createOscillator();
    const pitchLFOGain = ctx.createGain();
    pitchLFO.type = 'sine';
    pitchLFO.frequency.value = 3.5;
    pitchLFOGain.gain.value  = 2;     // initial wobble ± 2 cents → rises
    pitchLFO.connect(pitchLFOGain);
    // Connect to all internal osc detune params via the layer's master gain
    // (We modulate the filter frequency as a proxy for "pitch destabilisation")
    pitchLFOGain.connect(humFilter.frequency);

    // Gain tremolo on plasma — becomes more intense as charge climbs
    const plasmaLFO = createLFO(ctx, 6.0, 0, plasmaBase.gain.gain, 'sine');

    // ── One-shot helper ─────────────────────────────────────────
    function fireOneShot(t) {
      if (_stopped) return;
      _activeOneShots++;

      const type = Math.random();

      if (type < 0.40) {
        // Electrical spark — short, high-freq, randomised pan
        const buf = ctx.createBuffer(1, ctx.sampleRate * 0.04, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;

        const filt = ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.value = 4000 + Math.random() * 4000;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.08 + _chargeIntensity * 0.10, t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);

        const pan = ctx.createStereoPanner();
        pan.pan.value = Math.random() * 2 - 1;

        src.connect(filt); filt.connect(env); env.connect(pan); pan.connect(sectorOut);
        src.start(t);
        src.onended = () => {
          try { src.disconnect(); filt.disconnect(); env.disconnect(); pan.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else if (type < 0.75) {
        // Capacitor discharge — rising then falling tone
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const startFreq = 200 + _chargeIntensity * 600;
        osc.frequency.setValueAtTime(startFreq, t);
        osc.frequency.exponentialRampToValueAtTime(startFreq * 0.3, t + 0.18);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.10, t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.20);

        osc.connect(env); env.connect(reverb); env.connect(sectorOut);
        osc.start(t); osc.stop(t + 0.22);
        osc.onended = () => {
          try { osc.disconnect(); env.disconnect(); } catch (_) {}
          _activeOneShots--;
        };

      } else {
        // Magnetic pulse — low, short thud
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 55 + Math.random() * 30;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.18, t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

        osc.connect(env); env.connect(sectorOut);
        osc.start(t); osc.stop(t + 0.15);
        osc.onended = () => {
          try { osc.disconnect(); env.disconnect(); } catch (_) {}
          _activeOneShots--;
        };
      }

      // As charge builds, one-shots get more frequent (1.8 → 0.5 s gap)
      _nextOneShotDelay = Math.max(0.5, 1.8 - _chargeIntensity * 1.3) + Math.random() * 1.2;
    }

    return {
      get activeOneShots() { return _activeOneShots; },
      get filterFrequency() { return humFilter.frequency.value; },

      start() {
        if (_started || _stopped) return;
        _started = true;

        humBase.start();
        plasmaBase.start();
        electricNoise.start();
        vibrationOsc.start();
        pitchLFO.start();
        plasmaLFO.start();

        const now = ctx.currentTime;
        _lastOneShot = now;

        // Sector fade-in
        sectorOut.gain.setValueAtTime(0, now);
        sectorOut.gain.linearRampToValueAtTime(1, now + 2.0);

        // Layer attacks
        applyAttack(humBase.gain.gain,      now, 0.25, 2.0);
        applyAttack(plasmaBase.gain.gain,   now, 0.12, 3.5);
        applyAttack(electricNoise.gain.gain,now, 0.08, 2.5);
        applyAttack(vibrationOsc.gain.gain, now, 0.18, 3.0);
      },

      stop() {
        if (_stopped) return;
        _stopped = true;

        humBase.stop();
        plasmaBase.stop();
        electricNoise.stop();
        vibrationOsc.stop();
        try { pitchLFO.stop(); } catch (_) {}
        plasmaLFO.stop();

        try {
          pitchLFOGain.disconnect();
          humFilter.disconnect();
          plasmaFilter.disconnect();
          electricFilter.disconnect();
          reverb.disconnect(); reverbSend.disconnect();
          sectorOut.disconnect();
        } catch (_) {}
      },

      reenter(t) {
        const now = t || ctx.currentTime;
        fireOneShot(now);
      },

      update(progress, delta, t) {
        if (!_started || _stopped) return;

        // Sector spans 0.35 → 0.44
        _chargeIntensity = Math.max(0, Math.min(1, (progress - 0.35) / 0.09));

        const freq = BASE_FREQ + _chargeIntensity * 80; // 80 → 160 Hz

        // Rise pitch of all hum oscillators via filter proxy + detune
        humFilter.frequency.setTargetAtTime(400 + _chargeIntensity * 2800, t, 0.2);
        plasmaFilter.frequency.setTargetAtTime(600 + _chargeIntensity * 1800, t, 0.2);
        electricFilter.frequency.setTargetAtTime(3000 - _chargeIntensity * 1500, t, 0.3);

        // Increase LFO depth — more unstable as we approach full charge
        pitchLFOGain.gain.setTargetAtTime(2 + _chargeIntensity * 40, t, 0.5);
        plasmaLFO.gain.gain.setTargetAtTime(_chargeIntensity * 0.08, t, 0.3);

        // Vibration strength
        vibrationOsc.gain.gain.setTargetAtTime(0.10 + _chargeIntensity * 0.25, t, 0.4);

        // One-shots
        if (t - _lastOneShot >= _nextOneShotDelay) {
          _lastOneShot = t;
          fireOneShot(t + 0.01);
        }
      },
    };
  },
};
