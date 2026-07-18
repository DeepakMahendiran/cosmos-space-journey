/**
 * AudioManager.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Cinematic Audio Engine — Foundation Layer (Phase 1)
 *
 * Responsibilities:
 *   • Web Audio API context lifecycle (create, suspend, resume, close)
 *   • Autoplay policy handling — context unlocks on first user gesture
 *   • Master bus chain: masterGain → DynamicsCompressor → destination
 *   • Sector registration & crossfade framework
 *   • Mute / unmute with smooth gain ramp
 *   • Per-frame update delegated to the active sector instance
 *   • Global window CustomEvent listeners (from audio-hooks.js)
 *   • Proper dispose / cleanup
 *
 * NOT in this file:
 *   • Any actual soundscapes (those go in /audio/sectors/)
 *   • Synthesis helpers (those go in /audio/synth.js — Phase 2)
 * ════════════════════════════════════════════════════════════════
 */

// ── Sector boundary map ─────────────────────────────────────────
// Defines which audio sector is active at each scroll progress range.
// These ranges must match the scroll timeline in scroll.js.
export const SECTOR_BOUNDARIES = [
  { from: 0.000, to: 0.100, name: 'earth-orbit'    },
  { from: 0.100, to: 0.350, name: 'leaving-earth'  },
  { from: 0.350, to: 0.440, name: 'engine-charging' },
  { from: 0.440, to: 0.650, name: 'warp-corridor'  },
  { from: 0.650, to: 0.730, name: 'warp-exit'      },
  { from: 0.730, to: 0.900, name: 'nebula'         },
  { from: 0.900, to: 0.950, name: 'asteroid-belt'  },
  { from: 0.950, to: 0.976, name: 'deep-space'     },
  { from: 0.976, to: 1.000, name: 'black-hole'     },
];

// Default crossfade duration (seconds) — used when no table entry exists
const DEFAULT_CROSSFADE_S = 2.5;

// ── Crossfade timing table ───────────────────────────────────────
// Defines cinematic transition durations for each sector pair.
// Format: 'from->to': seconds
const CROSSFADE_TABLE = {
  'earth-orbit->leaving-earth':      3.0,  // gentle departure
  'leaving-earth->engine-charging':  2.5,  // smooth tension rise
  'engine-charging->warp-corridor':  0.8,  // punchy ignition
  'warp-corridor->warp-exit':        2.0,  // energy decompression
  'warp-exit->nebula':               3.5,  // mechanical → ethereal
  'nebula->asteroid-belt':           2.5,  // wonder → alertness
  'asteroid-belt->deep-space':       3.0,  // tension → silence
  'deep-space->black-hole':          4.5,  // silence before the abyss
  // Reverse transitions (scroll back)
  'leaving-earth->earth-orbit':      2.5,
  'engine-charging->leaving-earth':  2.0,
  'warp-corridor->engine-charging':  1.5,
  'warp-exit->warp-corridor':        1.5,
  'nebula->warp-exit':               3.0,
  'asteroid-belt->nebula':           2.5,
  'deep-space->asteroid-belt':       2.5,
  'black-hole->deep-space':          3.0,
};

// ── Per-sector gain normalization ────────────────────────────────
// Applied to the crossfade fader so perceived loudness follows the
// emotional arc without touching individual sector implementations.
// 1.0 = reference (Warp Corridor peak); everything else is relative.
const SECTOR_NORM = {
  'earth-orbit':     0.70,  // calm, intimate
  'leaving-earth':   0.80,  // builds gently
  'engine-charging': 0.90,  // increasing tension
  'warp-corridor':   1.00,  // peak loudness reference
  'warp-exit':       0.88,  // decompression
  'nebula':          0.75,  // spacious, wide
  'asteroid-belt':   0.85,  // controlled tension
  'deep-space':      0.50,  // intentionally sparse
  'black-hole':      1.00,  // overwhelming — returns to full
};

// LocalStorage keys for persistent user settings
const LS_VOLUME = 'cosmos:audio:volume';
const LS_MUTED  = 'cosmos:audio:muted';

// Gain ramp duration for mute / unmute (seconds)
const MUTE_RAMP_S = 0.35;

// How often (in ms) the per-frame update is throttled when the
// audio context is still suspended (avoids burning CPU before unlock)
const SUSPENDED_THROTTLE_MS = 200;

// ── AudioManager class ──────────────────────────────────────────

class AudioManager {
  constructor() {
    /** @type {AudioContext|null} */
    this._ctx = null;

    /** @type {GainNode|null} — top-level volume knob */
    this._masterGain = null;

    /** @type {DynamicsCompressorNode|null} — smooths levels */
    this._compressor = null;

    /** @type {DynamicsCompressorNode|null} — brickwall limiter */
    this._limiter = null;

    /** @type {GainNode|null} — ambient music bus */
    this._ambientBus = null;

    /** @type {GainNode|null} — sound effects bus */
    this._sfxBus = null;

    /** @type {GainNode|null} — user interface audio bus */
    this._uiBus = null;

    /** @type {boolean} */
    this._muted = false;

    /** @type {number} — 0..1 linear slider value */
    this._masterVolume = 0.85;

    /** @type {boolean} — true once AudioContext.state === 'running' */
    this._unlocked = false;

    /** @type {boolean} — true after init() has been called */
    this._initialized = false;

    /** @type {boolean} — true while a dispose() is in progress */
    this._disposed = false;

    /**
     * Sector registry.
     * key:   sector name string
     * value: SectorDescriptor  { create(ctx, outputBus) → SectorInstance }
     * @type {Map<string, SectorDescriptor>}
     */
    this._sectors = new Map();

    /**
     * Active sector instances currently producing audio.
     * Multiple instances can coexist briefly during crossfades.
     * key:   sector name
     * value: { instance: SectorInstance, gainNode: GainNode, fadeOutTimer: number|null }
     * @type {Map<string, object>}
     */
    this._activeInstances = new Map();

    /**
     * Cached sector instances kept alive to prevent restarting ambient loops.
     * key: sector name
     * value: { instance: SectorInstance, lastActive: number }
     * @type {Map<string, object>}
     */
    this._persistentInstances = new Map();

    /** @type {string|null} */
    this._currentSector = null;

    /** @type {string|null} */
    this._previousSector = null;

    /** @type {string|null} */
    this._pendingSector = null;

    /** @type {number} — last progress value, to detect sector changes */
    this._lastProgress = -1;

    /** @type {number} — 0 to 1 representing the current crossfade progress */
    this._transitionProgress = 0;

    /** @type {boolean} */
    this._isTransitioning = false;

    /** @type {number} — timestamp of last suspended-state throttle check */
    this._lastSuspendedCheck = 0;

    // Bound handler refs (needed for removeEventListener)
    this._onFirstInteraction  = this._handleFirstInteraction.bind(this);
    this._onVisibilityChange  = this._handleVisibilityChange.bind(this);
    this._onSignalLost        = this._handleSignalLost.bind(this);
    this._onSignalCancelled   = this._handleSignalCancelled.bind(this);
    this._onRestored          = this._handleRestored.bind(this);
  }

  // ════════════════════════════════════════════════════════════
  // PUBLIC API — Lifecycle
  // ════════════════════════════════════════════════════════════

  /**
   * Initialise the Web Audio API context and master bus.
   * Safe to call multiple times — only runs once.
   *
   * @returns {AudioManager} this, for chaining
   */
  init() {
    if (this._initialized || this._disposed) return this;
    this._initialized = true;

    try {
      // Restore persisted user preferences
      const savedVolume = parseFloat(localStorage.getItem(LS_VOLUME) ?? '0.85');
      const savedMuted  = localStorage.getItem(LS_MUTED) === 'true';
      if (!isNaN(savedVolume)) this._masterVolume = Math.max(0, Math.min(1, savedVolume));

      // Standard + Safari prefixed
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        return this;
      }

      this._ctx = new AudioCtx();
      this._buildMasterBus();
      this._attachUnlockListeners();
      this._attachEventListeners();

      // Apply saved mute state after bus is built
      if (savedMuted) this.mute();

      // If the browser auto-starts the context (some do), mark as unlocked
      if (this._ctx.state === 'running') {
        this._unlocked = true;
      } else {
      }
    } catch (err) {
    }

    return this;
  }

  /**
   * Register a sector descriptor.
   * Descriptors are factory objects with a single `create()` method.
   * The real soundscape implementations are passed in Phase 2+.
   *
   * @param {string}           name       - Unique sector identifier
   * @param {SectorDescriptor} descriptor - { create(ctx, outputBus) → SectorInstance }
   * @returns {AudioManager} this
   */
  registerSector(name, descriptor) {
    if (!name || typeof descriptor?.create !== 'function') {
      return this;
    }
    this._sectors.set(name, descriptor);
    return this;
  }

  /**
   * Immediately transition to a named sector with an optional crossfade.
   * Safe to call even before unlock — will queue the transition.
   *
   * @param {string} name           - Target sector name
   * @param {number} [duration]     - Crossfade duration in seconds
   * @param {number} [startVolume]  - Incoming sector start gain (0..1)
   */
  transitionTo(name, duration = DEFAULT_CROSSFADE_S, startVolume = 0) {
    if (name === this._currentSector) return;
    if (!this._sectors.has(name)) {
      return;
    }

    if (!this._unlocked || !this._ctx) {
      // Queue it — will be processed after unlock
      this._pendingSector = name;
      return;
    }

    this._crossfadeTo(name, duration, startVolume);
  }

  /**
   * Per-frame update — call this every animation frame.
   * Automatically detects sector changes from scroll progress.
   *
   * @param {number} progress  - Scroll progress 0..1
   * @param {number} [delta]   - Frame delta seconds
   */
  update(progress, delta = 0.016) {
    if (!this._initialized || this._disposed) return;
    if (!this._ctx) return;

    // Throttle while suspended to avoid busy work before user interaction
    if (this._ctx.state === 'suspended') {
      const now = performance.now();
      if (now - this._lastSuspendedCheck < SUSPENDED_THROTTLE_MS) return;
      this._lastSuspendedCheck = now;
    }

    // ── Update Transition Progress ──────────────────────────────
    if (this._isTransitioning && this._transitionStartTime !== undefined) {
      const now = this._ctx.currentTime;
      const elapsed = now - this._transitionStartTime;
      this._transitionProgress = Math.min(1.0, elapsed / this._transitionDuration);
      if (this._transitionProgress >= 1.0) {
        this._isTransitioning = false;
      }
    }

    // ── Auto-transition based on scroll progress ────────────────
    const targetSector = this._resolveSector(progress);
    if (targetSector && targetSector !== this._currentSector) {
      const crossfadeDuration = this._computeCrossfade(this._currentSector, targetSector);
      this.transitionTo(targetSector, crossfadeDuration);
    }

    // ── Delegate per-frame update to active sector instances ────
    // We update all active instances, useful during crossfades so the outgoing sector
    // can also react to its last moments.
    this._activeInstances.forEach(({ instance }) => {
      if (instance?.update) {
        try {
          instance.update(progress, delta, this._ctx.currentTime);
        } catch (err) {
        }
      }
    });

    this._lastProgress = progress;
  }

  /**
   * Maps a linear 0-1 slider value to a more natural logarithmic gain curve.
   * Uses an exponential curve (e.g. x^2 or similar) for perceived loudness.
   * @param {number} value (0 to 1)
   * @returns {number} mapped gain value
   */
  _mapVolume(value) {
    // Simple power curve for natural hearing perception
    return Math.pow(value, 2.5);
  }

  /**
   * Set master volume using a logarithmic curve.
   *
   * @param {number} volume    - 0..1 linear slider value
   * @param {number} [rampMs]  - Ramp duration in milliseconds
   */
  setMasterVolume(volume, rampMs = 300) {
    this._masterVolume = Math.max(0, Math.min(1, volume));
    if (!this._masterGain || this._muted) return;
    
    const targetGain = this._mapVolume(this._masterVolume);
    const t = this._ctx.currentTime;
    
    this._masterGain.gain.cancelScheduledValues(t);
    this._masterGain.gain.setValueAtTime(this._masterGain.gain.value, t);
    this._masterGain.gain.linearRampToValueAtTime(targetGain, t + rampMs / 1000);
    try { localStorage.setItem(LS_VOLUME, this._masterVolume.toString()); } catch (_) {}
  }

  /** Mute — ramps master gain to 0 over MUTE_RAMP_S. */
  mute() {
    if (this._muted || !this._masterGain) return;
    this._muted = true;
    const t = this._ctx.currentTime;
    this._masterGain.gain.cancelScheduledValues(t);
    this._masterGain.gain.setValueAtTime(this._masterGain.gain.value, t);
    this._masterGain.gain.linearRampToValueAtTime(0, t + MUTE_RAMP_S);
    document.getElementById('audio-mute-btn')?.classList.add('muted');
    try { localStorage.setItem(LS_MUTED, 'true'); } catch (_) {}
  }

  /** Unmute — ramps master gain back to stored volume over MUTE_RAMP_S. */
  unmute() {
    if (!this._muted || !this._masterGain) return;
    this._muted = false;
    const t = this._ctx.currentTime;
    const targetGain = this._mapVolume(this._masterVolume);
    this._masterGain.gain.cancelScheduledValues(t);
    this._masterGain.gain.setValueAtTime(0, t);
    this._masterGain.gain.linearRampToValueAtTime(targetGain, t + MUTE_RAMP_S);
    document.getElementById('audio-mute-btn')?.classList.remove('muted');
    try { localStorage.setItem(LS_MUTED, 'false'); } catch (_) {}
  }

  /** Toggle mute state. */
  toggleMute() {
    this._muted ? this.unmute() : this.mute();
  }

  /** @returns {boolean} */
  get isMuted() { return this._muted; }

  /** @returns {number} 0..1 */
  get masterVolume() { return this._masterVolume; }

  /** @returns {string|null} Active sector name */
  get currentSector() { return this._currentSector; }

  /** @returns {string|null} Previous sector name */
  get previousSector() { return this._previousSector; }

  /** @returns {number} 0..1 transition progress */
  get transitionProgress() { return this._transitionProgress; }

  /** @returns {boolean} */
  get isTransitioning() { return this._isTransitioning; }

  /** @returns {AudioContext|null} */
  get context() { return this._ctx; }

  /** @returns {GainNode|null} The primary ambient routing bus */
  get ambientBus() { return this._ambientBus; }
  
  /** @returns {GainNode|null} The SFX routing bus */
  get sfxBus() { return this._sfxBus; }
  
  /** @returns {GainNode|null} The UI sound routing bus */
  get uiBus() { return this._uiBus; }

  /** @returns {GainNode|null} Legacy master bus fallback */
  get masterBus() { return this._ambientBus; }

  /** @returns {boolean} */
  get isUnlocked() { return this._unlocked; }

  /**
   * Returns real-time stats from the currently active sector instance
   * and the master limiter. Used by debug.js without tightly coupling
   * sector implementations to the manager.
   *
   * @returns {{ activeOneShots: number, filterFrequency: number, limiterReduction: number }}
   */
  getActiveSectorStats() {
    const stats = {
      activeOneShots:   0,
      filterFrequency:  0,
      limiterReduction: 0,
      activeInstances:  this._activeInstances.size,
      contextState:     this._ctx?.state ?? 'closed',
    };

    const active = this._activeInstances.get(this._currentSector);
    if (active?.instance) {
      stats.activeOneShots  = active.instance.activeOneShots  ?? 0;
      stats.filterFrequency = active.instance.filterFrequency ?? 0;
    }

    if (this._limiter) {
      stats.limiterReduction = this._limiter.reduction ?? 0;
    }

    return stats;
  }

  /**
   * Instantly stops all instances and resets manager state for a soft relaunch.
   */
  reset() {
    if (this._disposed) return;
    
    // Stop all active sector instances
    this._activeInstances.forEach(({ instance, gainNode, fadeOutTimer }) => {
      clearTimeout(fadeOutTimer);
      try { instance?.stop?.(); } catch (_) {}
      try { gainNode?.disconnect(); } catch (_) {}
    });
    this._activeInstances.clear();

    // Stop all persistent sector instances
    this._persistentInstances.forEach(({ instance, gainNode }) => {
      try { instance?.stop?.(); } catch (_) {}
      try { gainNode?.disconnect(); } catch (_) {}
    });
    this._persistentInstances.clear();

    this._currentSector = null;
    this._pendingSector = null;
    this._isTransitioning = false;
    this._transitionProgress = 0;
    
    // Restore master volume just in case it was muted by the ending
    if (this._masterGain && this._ctx) {
      const t = this._ctx.currentTime;
      this._masterGain.gain.cancelScheduledValues(t);
      this._masterGain.gain.setValueAtTime(this._masterGain.gain.value, t);
      this._masterGain.gain.linearRampToValueAtTime(1.0, t + 0.1);
    }
  }

  /**
   * Stop all audio and release Web Audio resources.
   * Should be called when the page unloads.
   */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    // Stop and clean all active sector instances
    this._activeInstances.forEach(({ instance, gainNode, fadeOutTimer }) => {
      clearTimeout(fadeOutTimer);
      try { instance?.stop?.(); } catch (_) {}
      try { gainNode?.disconnect(); } catch (_) {}
    });
    this._activeInstances.clear();

    // Clean up persistent instances as well
    this._persistentInstances.forEach(({ instance, gainNode }) => {
      try { instance?.stop?.(); } catch (_) {}
      try { gainNode?.disconnect(); } catch (_) {}
    });
    this._persistentInstances.clear();

    // Detach all listeners
    this._detachUnlockListeners();
    this._detachEventListeners();

    // Close the AudioContext
    if (this._ctx && this._ctx.state !== 'closed') {
      this._ctx.close().then(() => {
      });
    }
    this._ctx        = null;
    this._masterGain = null;
    this._compressor = null;
  }

  // ════════════════════════════════════════════════════════════
  // PRIVATE — Master Bus
  // ════════════════════════════════════════════════════════════

  _buildMasterBus() {
    const ctx = this._ctx;

    // 1. Limiter — brick-wall protection just before destination
    this._limiter = ctx.createDynamicsCompressor();
    this._limiter.threshold.value = -2.0;
    this._limiter.knee.value      = 0.0;
    this._limiter.ratio.value     = 20.0; // Hard limiting
    this._limiter.attack.value    = 0.001;
    this._limiter.release.value   = 0.1;
    this._limiter.connect(ctx.destination);

    // 2. DynamicsCompressor — smooths levels musically
    this._compressor = ctx.createDynamicsCompressor();
    this._compressor.threshold.value = -18;
    this._compressor.knee.value      =  12;
    this._compressor.ratio.value     =   4;
    this._compressor.attack.value    = 0.004;
    this._compressor.release.value   = 0.25;
    this._compressor.connect(this._limiter);

    // 3. Master gain — global volume + mute point
    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = this._mapVolume(this._masterVolume);
    this._masterGain.connect(this._compressor);
    
    // 4. Sub-buses
    this._ambientBus = ctx.createGain();
    this._ambientBus.gain.value = 1.0;
    this._ambientBus.connect(this._masterGain);
    
    this._sfxBus = ctx.createGain();
    this._sfxBus.gain.value = 1.0;
    this._sfxBus.connect(this._masterGain);
    
    this._uiBus = ctx.createGain();
    this._uiBus.gain.value = 1.0;
    this._uiBus.connect(this._masterGain);

  }

  // ════════════════════════════════════════════════════════════
  // PRIVATE — Sector Crossfade
  // ════════════════════════════════════════════════════════════

  /**
   * Core crossfade logic.
   * 1. Creates a per-sector GainNode (the "fader")
   * 2. Starts the new sector instance, connected through the fader
   * 3. Ramps the new fader from 0 → 1 over `duration`
   * 4. Ramps the outgoing fader from its current value → 0 over `duration`
   * 5. Stops and disconnects the outgoing instance after the fade
   *
   * @private
   */
  _crossfadeTo(name, duration, startVolume) {
    const ctx        = this._ctx;
    const now        = ctx.currentTime;
    const descriptor = this._sectors.get(name);

    // ── Look up mixing normalization for this sector ─────────────
    const norm = SECTOR_NORM[name] ?? 1.0;

    // ── Check Persistent Cache ──────────────────────────────────
    let cached = this._persistentInstances.get(name);
    if (cached && (now - cached.lastActive > 60)) {
      // Recreate if inactive for too long
      try { cached.instance?.stop?.(); } catch(_) {}
      try { cached.gainNode?.disconnect(); } catch(_) {}
      this._persistentInstances.delete(name);
      cached = null;
    }

    let instance;
    let incomingFader;

    if (cached) {
      instance = cached.instance;
      incomingFader = cached.gainNode;
      // Re-use fader and fade in
      incomingFader.gain.cancelScheduledValues(now);
      incomingFader.gain.setValueAtTime(incomingFader.gain.value, now);
      incomingFader.gain.linearRampToValueAtTime(norm, now + duration);
      // Trigger entry cues
      instance.reenter?.(now);
      
      // Update last active
      cached.lastActive = now;
    } else {
      // ── Create the incoming sector's GainNode ────────────────────
      incomingFader = ctx.createGain();
      incomingFader.gain.setValueAtTime(startVolume, now);
      incomingFader.gain.linearRampToValueAtTime(norm, now + duration);
      // Sectors connect to ambient bus by default
      incomingFader.connect(this._ambientBus);

      // ── Instantiate the sector ──────────────────────────────────
      try {
        instance = descriptor.create(ctx, incomingFader);
        instance.start?.();
        this._persistentInstances.set(name, { instance, gainNode: incomingFader, lastActive: now });
      } catch (err) {
        incomingFader.disconnect();
        return;
      }
    }

    // ── Manage State ────────────────────────────────────────────
    this._previousSector = this._currentSector;
    this._isTransitioning = true;
    this._transitionProgress = 0;
    
    // Simulate transition progress over time (in real implementation, 
    // it could be tied to scroll progress, but here we just animate it over `duration`)
    // A clean way is using GSAP or a simple RAF loop, but since `update` is called
    // per frame, we'll track transition start time and update `_transitionProgress` in `update()`.
    this._transitionStartTime = now;
    this._transitionDuration = duration;

    // ── Fade out the previous sector ────────────────────────────
    const outgoing = this._activeInstances.get(this._currentSector);
    if (outgoing) {
      const { gainNode: outFader, instance: outInstance, fadeOutTimer } = outgoing;
      clearTimeout(fadeOutTimer);
      
      const prevSectorName = this._currentSector;
      outFader.gain.cancelScheduledValues(now);
      outFader.gain.setValueAtTime(outFader.gain.value, now);
      outFader.gain.linearRampToValueAtTime(0, now + duration);

      const timer = setTimeout(() => {
        // We do NOT stop() the instance or disconnect() the fader here.
        // We just remove it from _activeInstances so it stops receiving update() calls.
        this._activeInstances.delete(prevSectorName);
        
        const cachedOut = this._persistentInstances.get(prevSectorName);
        if (cachedOut) cachedOut.lastActive = this._ctx.currentTime;
      }, (duration + 0.15) * 1000);

      outgoing.fadeOutTimer = timer;
    }

    // ── Register the new instance ────────────────────────────────
    this._activeInstances.set(name, {
      instance,
      gainNode: incomingFader,
      fadeOutTimer: null,
    });

    const prev = this._currentSector;
    this._currentSector = name;
    this._pendingSector = null;
  }

  /**
   * Determine target sector name from scroll progress.
   * Returns null if no boundary matches.
   *
   * @param {number} progress
   * @returns {string|null}
   * @private
   */
  _resolveSector(progress) {
    for (const { from, to, name } of SECTOR_BOUNDARIES) {
      if (progress >= from && progress < to) return name;
    }
    // Clamp to last sector at progress === 1.0
    if (progress >= 1.0) return SECTOR_BOUNDARIES[SECTOR_BOUNDARIES.length - 1].name;
    return null;
  }

  /**
   * Look up the crossfade duration for a given sector pair.
   * Uses CROSSFADE_TABLE for cinematic pacing; falls back to DEFAULT.
   *
   * @param {string|null} from
   * @param {string}      to
   * @returns {number} seconds
   * @private
   */
  _computeCrossfade(from, to) {
    if (!from) return DEFAULT_CROSSFADE_S;
    const key = `${from}->${to}`;
    return CROSSFADE_TABLE[key] ?? DEFAULT_CROSSFADE_S;
  }

  // ════════════════════════════════════════════════════════════
  // PRIVATE — Autoplay Unlock
  // ════════════════════════════════════════════════════════════

  _attachUnlockListeners() {
    const events = ['click', 'touchstart', 'keydown', 'scroll', 'pointerdown'];
    events.forEach(e => window.addEventListener(e, this._onFirstInteraction, { once: true, passive: true }));
  }

  _detachUnlockListeners() {
    const events = ['click', 'touchstart', 'keydown', 'scroll', 'pointerdown'];
    events.forEach(e => window.removeEventListener(e, this._onFirstInteraction));
  }

  _handleFirstInteraction() {
    if (this._unlocked || !this._ctx) return;

    if (this._ctx.state === 'suspended') {
      this._ctx.resume().then(() => {
        this._unlocked = true;
        this._showAudioIndicator();

        // If a sector was queued before unlock, start it now
        if (this._pendingSector) {
          this._crossfadeTo(this._pendingSector, DEFAULT_CROSSFADE_S, 0);
        }
      }).catch(err => {
      });
    } else if (this._ctx.state === 'running') {
      this._unlocked = true;
      this._showAudioIndicator();
      if (this._pendingSector) {
        this._crossfadeTo(this._pendingSector, DEFAULT_CROSSFADE_S, 0);
      }
    }
  }

  /** Briefly pulse the audio indicator dot in the navbar. @private */
  _showAudioIndicator() {
    const dot = document.getElementById('audio-active-dot');
    if (!dot) return;
    dot.style.opacity = '1';
    dot.style.transform = 'scale(1.4)';
    setTimeout(() => {
      dot.style.transform = 'scale(1)';
      dot.style.opacity   = '0.55';
    }, 600);
  }

  // ════════════════════════════════════════════════════════════
  // PRIVATE — CustomEvent Listeners (audio-hooks.js events)
  // ════════════════════════════════════════════════════════════

  _attachEventListeners() {
    // Tab/window visibility — suspend audio when tab is hidden
    document.addEventListener('visibilitychange', this._onVisibilityChange);

    // Journey ending events
    window.addEventListener('cosmos:audio:signal-lost', this._onSignalLost);
    window.addEventListener('cosmos:audio:signal-cancelled', this._onSignalCancelled);
    window.addEventListener('cosmos:audio:restored',    this._onRestored);
  }

  _detachEventListeners() {
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    window.removeEventListener('cosmos:audio:signal-lost', this._onSignalLost);
    window.removeEventListener('cosmos:audio:signal-cancelled', this._onSignalCancelled);
    window.removeEventListener('cosmos:audio:restored',    this._onRestored);
  }

  _handleVisibilityChange() {
    if (!this._ctx) return;
    if (document.hidden) {
      this._ctx.suspend().catch(() => {});
    } else if (this._unlocked) {
      this._ctx.resume().catch(() => {});
    }
  }

  _handleSignalLost() {
    // Fade master to near-silence for the ending
    if (!this._masterGain) return;
    const t = this._ctx.currentTime;
    this._masterGain.gain.cancelScheduledValues(t);
    this._masterGain.gain.setValueAtTime(this._masterGain.gain.value, t);
    this._masterGain.gain.linearRampToValueAtTime(0, t + 3.5);
  }

  _handleSignalCancelled() {
    // Restore master volume if user scrolls back
    if (!this._masterGain) return;
    const t = this._ctx.currentTime;
    this._masterGain.gain.cancelScheduledValues(t);
    this._masterGain.gain.setValueAtTime(this._masterGain.gain.value, t);
    this._masterGain.gain.linearRampToValueAtTime(1.0, t + 2.0);
  }

  _handleRestored() {
    // Keep silent after ending — silence IS the storytelling here
  }
}

// ── Singleton export ────────────────────────────────────────────
// One shared instance for the entire application.
export const audioManager = new AudioManager();
