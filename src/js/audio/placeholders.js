/**
 * placeholders.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Audio — Phase 1 Placeholder Sectors
 *
 * Purpose:
 *   Provide minimal synthesized test tones for each journey sector
 *   so the AudioManager architecture can be verified end-to-end
 *   before any real soundscapes are written.
 *
 * Each placeholder:
 *   - Creates one oscillator + one gain node
 *   - Plays a distinct frequency / waveform so sectors are audibly
 *     distinguishable without needing real sounds
 *   - Implements the full SectorInstance interface:
 *       start()                     — begin audio
 *       stop()                      — stop + disconnect nodes
 *       update(progress, delta, t)  — per-frame hook (no-op here)
 *
 * Replace these descriptors with real sector implementations in Phase 2.
 * ════════════════════════════════════════════════════════════════
 */

/**
 * Build a minimal placeholder sector descriptor.
 *
 * @param {number} frequency  - Oscillator frequency in Hz
 * @param {string} type       - OscillatorType ('sine'|'triangle'|'sawtooth'|'square')
 * @param {number} gain       - Output gain 0..1 (keep low — these are test tones)
 * @param {string} [label]    - Debug label for console output
 * @returns {SectorDescriptor}
 */
function placeholder(frequency, type = 'sine', gain = 0.04, label = '') {
  return {
    /**
     * Factory — called once per crossfade.
     * @param {AudioContext} ctx
     * @param {AudioNode}    outputBus  — connect everything here
     * @returns {SectorInstance}
     */
    create(ctx, outputBus) {
      // ── Oscillator ─────────────────────────────────────────────
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, ctx.currentTime);

      // ── Gain ───────────────────────────────────────────────────
      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(gain, ctx.currentTime);

      // ── Low-pass filter ────────────────────────────────────────
      // Softens the raw oscillator tone so it doesn't pierce during testing
      const lpf = ctx.createBiquadFilter();
      lpf.type            = 'lowpass';
      lpf.frequency.value = 600;
      lpf.Q.value         = 0.5;

      // ── Graph: osc → gainNode → lpf → outputBus ───────────────
      osc.connect(gainNode);
      gainNode.connect(lpf);
      lpf.connect(outputBus);

      // ── Lifecycle ──────────────────────────────────────────────
      let _started = false;
      let _stopped = false;

      return {
        start() {
          if (_started || _stopped) return;
          _started = true;
          osc.start();
          if (label) console.log(`[Placeholder] ▶ ${label} @ ${frequency}Hz [${type}]`);
        },

        stop() {
          if (_stopped) return;
          _stopped = true;
          try { osc.stop(); }     catch (_) {}
          try { osc.disconnect(); }  catch (_) {}
          try { gainNode.disconnect(); } catch (_) {}
          try { lpf.disconnect(); }  catch (_) {}
          if (label) console.log(`[Placeholder] ■ ${label} stopped`);
        },

        /**
         * Per-frame hook — placeholder sectors do nothing here.
         * Real sectors will modulate parameters, update LFOs, etc.
         * @param {number} _progress
         * @param {number} _delta
         * @param {number} _t  — AudioContext.currentTime
         */
        update(_progress, _delta, _t) {
          // no-op in placeholder
        },
      };
    },
  };
}

// ── Sector Placeholder Definitions ─────────────────────────────
// Frequencies are chosen to be musically distinct and non-jarring
// at very low gain. They do NOT represent the final soundscape.

export const PLACEHOLDER_SECTORS = {
  // 0.00 – 0.10 — Earth Orbit
  // Calm, in the octave of a cello's open C
  'earth-orbit': placeholder(110, 'sine', 0.035, 'Earth Orbit'),

  // 0.10 – 0.35 — Leaving Earth
  // Slightly higher — sense of movement upward
  'leaving-earth': placeholder(146.8, 'triangle', 0.030, 'Leaving Earth'),

  // 0.35 – 0.44 — Engine Charging
  // Triangle wave at 60 Hz — electrical buzz feel
  'engine-charging': placeholder(60, 'triangle', 0.045, 'Engine Charging'),

  // 0.44 – 0.65 — Warp Corridor
  // Sawtooth for harmonic richness; deeper pitch for power
  'warp-corridor': placeholder(55, 'sawtooth', 0.060, 'Warp Corridor'),

  // 0.65 – 0.73 — Warp Exit
  // Higher frequency, sine — contrast with warp's sawtooth
  'warp-exit': placeholder(220, 'sine', 0.025, 'Warp Exit'),

  // 0.73 – 0.90 — Nebula
  // Soft, mid-high — ethereal
  'nebula': placeholder(196, 'sine', 0.028, 'Nebula'),

  // 0.90 – 0.95 — Asteroid Belt
  // Square wave, pulsing feel — mechanical
  'asteroid-belt': placeholder(98, 'square', 0.022, 'Asteroid Belt'),

  // 0.95 – 0.976 — Deep Space
  // Sub-bass threshold — barely audible, mostly felt
  'deep-space': placeholder(32, 'sine', 0.055, 'Deep Space'),

  // 0.976 – 1.00 — Black Hole
  // Very low, triangle — heavy and oppressive
  'black-hole': placeholder(28, 'triangle', 0.065, 'Black Hole'),
};
