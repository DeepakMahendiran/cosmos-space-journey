/**
 * audio-hooks.js
 * ─────────────────────────────────────────────────────
 * Exposes event triggers for future audio integration.
 * Triggers dispatch CustomEvents on the window object.
 */

export const AudioEvents = {
  EARTH_AMBIENT: 'cosmos:audio:earth-ambient',
  WARP_START:    'cosmos:audio:warp-start',
  WARP_EXIT:     'cosmos:audio:warp-exit',
  NEBULA:        'cosmos:audio:nebula',
  ASTEROIDS:     'cosmos:audio:asteroids',
  DEEP_SPACE:    'cosmos:audio:deep-space',
  BLACK_HOLE:    'cosmos:audio:black-hole',
  CLICK:         'cosmos:audio:click',
  HOVER:         'cosmos:audio:hover',
  SIGNAL_LOST:   'cosmos:audio:signal-lost',
  RESTORED:      'cosmos:audio:restored'
};

/**
 * Dispatches a custom event to the global window scope.
 * Exposes hooks for third-party audio systems.
 *
 * @param {string} eventType - The AudioEvents constant name
 * @param {Object} [detail] - Optional metadata payload
 */
export function triggerAudioEvent(eventType, detail = {}) {
  console.log(`[AUDIO HOOK] Event Triggered: ${eventType}`, detail);
  const event = new CustomEvent(eventType, {
    detail: {
      timestamp: Date.now(),
      ...detail
    }
  });
  window.dispatchEvent(event);
}
