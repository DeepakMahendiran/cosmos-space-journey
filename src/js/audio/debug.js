/**
 * src/js/audio/debug.js
 * ════════════════════════════════════════════════════════════════
 * COSMOS Audio Debug Panel  (Phase 4 — Mastering pass)
 *
 * Development-only overlay — toggled via Shift + D.
 * Displays real-time audio engine state without per-frame allocations.
 * ════════════════════════════════════════════════════════════════
 */

import { audioManager } from './AudioManager.js';

export function initAudioDebugPanel() {
  const panel = document.getElementById('audio-debug-panel');
  if (!panel) return;

  // ── DOM refs ───────────────────────────────────────────────────
  const elCurrent       = document.getElementById('debug-current-sector');
  const elPrev          = document.getElementById('debug-prev-sector');
  const elTransition    = document.getElementById('debug-transition');
  const elVol           = document.getElementById('debug-volume');
  const elMuted         = document.getElementById('debug-muted');
  const elUnlocked      = document.getElementById('debug-unlocked');
  // Phase 3A additions
  const elOneShots      = document.getElementById('debug-one-shots');
  const elFilterFreq    = document.getElementById('debug-filter-freq');
  const elLimiter       = document.getElementById('debug-limiter');
  // Phase 4 additions
  const elCtxState      = document.getElementById('debug-ctx-state');
  const elInstances     = document.getElementById('debug-instances');

  let isVisible = false;
  let rafId = null;

  // ── Toggle with Shift + D ──────────────────────────────────────
  window.addEventListener('keydown', (e) => {
    if (e.shiftKey && e.code === 'KeyD') {
      isVisible = !isVisible;
      panel.style.display = isVisible ? 'block' : 'none';
      if (isVisible) {
        updateLoop();
      } else {
        cancelAnimationFrame(rafId);
      }
    }
  });

  // ── RAF loop — only runs while panel is open ───────────────────
  function updateLoop() {
    if (!isVisible) return;

    // Core manager state
    if (elCurrent)    elCurrent.textContent    = audioManager.currentSector    || 'none';
    if (elPrev)       elPrev.textContent       = audioManager.previousSector   || 'none';
    if (elTransition) {
      elTransition.textContent = audioManager.isTransitioning
        ? audioManager.transitionProgress.toFixed(2)
        : '---';
    }
    if (elVol)        elVol.textContent        = audioManager.masterVolume.toFixed(2);
    if (elMuted)      elMuted.textContent      = audioManager.isMuted   ? 'YES' : 'NO';
    if (elUnlocked)   elUnlocked.textContent   = audioManager.isUnlocked ? 'YES' : 'NO';

    // Sector-level and engine stats
    const stats = audioManager.getActiveSectorStats();
    if (elOneShots)   elOneShots.textContent   = stats.activeOneShots;
    if (elFilterFreq) elFilterFreq.textContent = stats.filterFrequency > 0
      ? `${Math.round(stats.filterFrequency)} Hz`
      : '---';
    if (elLimiter)    elLimiter.textContent    = `${stats.limiterReduction.toFixed(1)} dB`;
    // Phase 4
    if (elCtxState)   elCtxState.textContent   = stats.contextState   ?? '---';
    if (elInstances)  elInstances.textContent  = stats.activeInstances ?? 0;

    rafId = requestAnimationFrame(updateLoop);
  }
}
