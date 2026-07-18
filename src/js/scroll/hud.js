/**
 * hud.js
 * ─────────────────────────────────────────────────────
 * Spacecraft cockpit HUD telemetry, mission log confirm system,
 * and ending sequence orchestrator for the COSMOS journey.
 *
 * All functions here are called from scroll.js each frame.
 */

import gsap from 'gsap';
import { triggerAudioEvent, AudioEvents } from '../audio-hooks.js';



let _overlayTimer = null;
let _lastSectorNum = null;
let _notifTimer = null;

function triggerSectorOverlay(num, name) {
  const overlay = document.getElementById('sector-entry-overlay');
  const numEl = document.getElementById('entry-sector-num');
  const nameEl = document.getElementById('entry-sector-name');
  if (!overlay || !numEl || !nameEl) return;

  numEl.textContent = num;
  nameEl.textContent = name;

  gsap.fromTo(overlay, 
    { opacity: 0, scale: 0.95 },
    { opacity: 1, scale: 1, duration: 0.8, ease: 'power2.out' }
  );

  clearTimeout(_overlayTimer);
  _overlayTimer = setTimeout(() => {
    gsap.to(overlay, { opacity: 0, scale: 1.05, duration: 0.8, ease: 'power2.in' });
  }, 2500);
}

export function triggerMissionNotification(title, message) {
  const toast = document.getElementById('notification-toast');
  const tTitle = document.getElementById('toast-title');
  const tMsg = document.getElementById('toast-message');
  if (!toast || !tTitle || !tMsg) return;

  tTitle.textContent = title;
  tMsg.textContent = message;

  gsap.fromTo(toast,
    { opacity: 0, x: 40 },
    { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }
  );

  clearTimeout(_notifTimer);
  _notifTimer = setTimeout(() => {
    gsap.to(toast, { opacity: 0, x: 20, duration: 0.5, ease: 'power2.in' });
  }, 2500);
}

function getSectorInfo(p) {
  if (p < 0.15) return { num: 1, name: 'EARTH ORBIT', logTitle: '[ NAV-SYS ]', logMsg: '✓ Orbit Established' };
  if (p < 0.40) return { num: 2, name: 'DEEP VOID', logTitle: '[ COMMS-LINK ]', logMsg: '✓ Left Earth Gravity' };
  if (p < 0.72) return { num: 3, name: 'WARP CORRIDOR', logTitle: '[ WARP-CORE ]', logMsg: '✓ Warp Corridor Stabilized' };
  if (p < 0.82) return { num: 4, name: 'WARP EXIT', logTitle: '[ NAV-SYS ]', logMsg: '✓ Deceleration Complete' };
  if (p < 0.90) return { num: 5, name: 'NEBULA', logTitle: '[ SENSORS ]', logMsg: '✓ Nebula Entry Confirmed' };
  if (p < 0.95) return { num: 6, name: 'ASTEROID BELT', logTitle: '[ SHIELDS ]', logMsg: '✓ Asteroid Belt Cleared' };
  if (p < 0.975) return { num: 7, name: 'DEEP SPACE', logTitle: '[ COMMS-LINK ]', logMsg: '✓ Deep Space Reached' };
  return { num: 8, name: 'EVENT HORIZON', logTitle: '[ CRITICAL ]', logMsg: '✓ Event Horizon Approaching' };
}

/**
 * Updates HUD DOM fields with context-aware values derived from scroll progress
 * and the live UNKNOWN proxy state (gravity strength).
 * @param {number} p       - scroll progress 0..1
 * @param {Object} UNKNOWN - { gravity, scale }
 */
export function updateHUD(p, UNKNOWN) {
  // Update in-card telemetry dynamically as scroll progresses (smooth interpolation)
  
  if (p < 0.20) {
    const v1 = document.getElementById('tel-vel1');
    const a1 = document.getElementById('tel-alt1');
    if (v1) v1.textContent = (7.8 + p * 12).toFixed(1) + ' KM/S';
    if (a1) a1.textContent = Math.round(p * 850) + ' KM';
  }
  
  if (p > 0.10 && p < 0.30) {
    const v2 = document.getElementById('tel-vel2');
    const d2 = document.getElementById('tel-dist2');
    const r2 = document.getElementById('tel-rad2');
    if (v2) v2.textContent = (150 + p * 800).toFixed(0) + ' KM/S';
    if (d2) d2.textContent = (p * 0.12).toFixed(3) + ' AU';
    if (r2) r2.textContent = (0.01 + p * 0.05).toFixed(2) + ' RAD/H';
  }

  if (p > 0.20 && p < 0.45) {
    const t3 = document.getElementById('tel-temp3');
    const s3 = document.getElementById('tel-surge3');
    if (t3) t3.textContent = Math.round(420 + (p - 0.2) * 800) + ' K';
    if (s3) s3.textContent = Math.round((p - 0.2) * 400) + ' MW';
  }

  if (p > 0.35 && p < 0.65) {
    const w4 = document.getElementById('tel-warp4');
    if (w4) w4.textContent = Math.max(0, ((p - 0.40) / 0.32 * 8.2)).toFixed(1);
  }

  if (p > 0.50 && p < 0.75) {
    const d5 = document.getElementById('tel-decel5');
    if (d5) d5.textContent = Math.max(0, 9.8 - (p - 0.5)*10).toFixed(1) + ' G';
  }

  if (p > 0.60 && p < 0.85) {
    const i6 = document.getElementById('tel-ion6');
    if (i6) i6.textContent = (1.48 + Math.sin(p * 20)*0.5).toFixed(2) + ' PPM';
  }

  if (p > 0.75 && p < 0.95) {
    const r7 = document.getElementById('tel-risk7');
    if (r7) r7.textContent = Math.round(40 + Math.abs(Math.sin(p * 60)) * 60) + '%';
  }

  if (p > 0.85 && p < 0.98) {
    const s8 = document.getElementById('tel-sig8');
    const d8 = document.getElementById('tel-dist8');
    if (s8) s8.textContent = Math.round(Math.max(0, 100 - (p - 0.85) * 800)) + '%';
    if (d8) d8.textContent = (p * 1.8).toFixed(2) + ' LY';
  }

  if (p > 0.95) {
    const g9 = document.getElementById('tel-grav9');
    const t9 = document.getElementById('tel-time9');
    if (g9) g9.textContent = (UNKNOWN.gravity * 3800).toFixed(0) + ' G';
    if (t9) t9.textContent = (UNKNOWN.gravity * 100).toFixed(1) + '%';
  }

  const info = getSectorInfo(p);

  // Trigger overlay and notification on sector change (ignore first load)
  if (_lastSectorNum !== info.num) {
    if (_lastSectorNum !== null) {
      triggerSectorOverlay('SECTOR ' + info.num, info.name);
      triggerMissionNotification(info.logTitle, info.logMsg);
    }
    _lastSectorNum = info.num;
  }
}

// ── Ending Sequence Orchestrator ────────────────────────────────

let _endingPlayed = false;
let _endingTimeouts = [];

/**
 * Plays the sequential climax ending once at scroll progress ~= 1.0.
 * Stage 1 → SIGNAL LOST glitch (3.5s after blackout)
 * Stage 2 → END OF TRANSMISSION (6.0s)
 * Stage 3 → RELAUNCH MISSION button (9.0s)
 * Restart click → graceful fade-to-black then reload
 */
export function playEndingSequence() {
  if (_endingPlayed) return;
  _endingPlayed = true;
  triggerAudioEvent(AudioEvents.SIGNAL_LOST);

  window.dispatchEvent(new Event('cosmos:ending-started'));

  const journeyEnd = document.getElementById('journey-end');
  const signalLost = document.getElementById('ending-signal-lost');
  const restored   = document.getElementById('ending-restored');
  const restartDiv = document.getElementById('ending-restart');
  const restartBtn = document.getElementById('restart-mission-btn');
  if (!journeyEnd) return;

  gsap.set(journeyEnd, { opacity: 0 });
  journeyEnd.removeAttribute('aria-hidden');

  // Stage 1
  _endingTimeouts.push(setTimeout(() => {
    gsap.to(journeyEnd, { opacity: 1, duration: 1.0 }); // longer fade
    signalLost?.querySelectorAll('.glitch-text').forEach((el, i) => {
      _endingTimeouts.push(setTimeout(() => {
        el.style.opacity = '1';
        el.classList.add('active');
      }, i * 520));
    });
  }, 3500));

  // Stage 2
  _endingTimeouts.push(setTimeout(() => {
    if (signalLost) gsap.to(signalLost, { opacity: 0, duration: 1.0 });
    if (restored) {
      restored.style.display = 'flex';
      gsap.fromTo(restored,
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 1.5, ease: 'power2.out' }
      );
    }
    triggerAudioEvent(AudioEvents.RESTORED);
  }, 6000));

  // Stage 3
  _endingTimeouts.push(setTimeout(() => {
    if (restartDiv) {
      restartDiv.style.display = 'flex';
      gsap.fromTo(restartDiv,
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 1.2, ease: 'power2.out' }
      );
    }
    
    // Soft Reset Relaunch
    const onRelaunch = () => {
      restartBtn.removeEventListener('click', onRelaunch);
      window.dispatchEvent(new Event('cosmos:relaunch'));
    };
    restartBtn?.addEventListener('click', onRelaunch);
  }, 9000));
}

/**
 * Cleanly resets the HUD back to pristine Earth Orbit state.
 */
export function resetHUD() {
  _endingPlayed = false;
  _lastSectorNum = null;
  
  _endingTimeouts.forEach(clearTimeout);
  _endingTimeouts = [];
  
  const journeyEnd = document.getElementById('journey-end');
  const signalLost = document.getElementById('ending-signal-lost');
  const restored   = document.getElementById('ending-restored');
  const restartDiv = document.getElementById('ending-restart');
  
  if (journeyEnd) {
    gsap.killTweensOf(journeyEnd);
    journeyEnd.style.opacity = '0';
    journeyEnd.setAttribute('aria-hidden', 'true');
  }
  
  if (signalLost) {
    gsap.killTweensOf(signalLost);
    signalLost.style.opacity = '1';
    signalLost.querySelectorAll('.glitch-text').forEach((el) => {
      el.style.opacity = '0';
      el.classList.remove('active');
    });
  }
  
  if (restored) {
    gsap.killTweensOf(restored);
    restored.style.opacity = '0';
    restored.style.display = 'none';
  }
  
  if (restartDiv) {
    gsap.killTweensOf(restartDiv);
    restartDiv.style.opacity = '0';
    restartDiv.style.display = 'none';
  }

  // Also reset telemetry visually so it doesn't leak
  const elementsToClear = [
    'tel-vel1', 'tel-alt1', 'tel-vel2', 'tel-dist2', 'tel-rad2',
    'tel-temp3', 'tel-surge3', 'tel-warp4', 'tel-decel5', 'tel-ion6',
    'tel-risk7', 'tel-sig8', 'tel-dist8', 'tel-grav9', 'tel-time9'
  ];
  elementsToClear.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '---';
  });
}
