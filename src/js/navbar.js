/**
 * navbar.js
 * ─────────────────────────────────────────────────────
 * Controls the floating, glassmorphism navbar.
 *
 * Responsibilities:
 *   - Animate navbar in after loading screen dismissal
 *   - Add scrolled state (more blur / tint on scroll)
 *   - Auto-hide on scroll down, reveal on scroll up
 *   - Mobile hamburger toggle
 *   - Hover underline effects (CSS handles the visual,
 *     JS only manages the active state)
 * ─────────────────────────────────────────────────────
 */

import gsap from 'gsap';
import { audioManager } from './audio/index.js';

/**
 * Initialises all navbar behaviour.
 * Call once after the DOM is ready.
 */
export function initNavbar() {
  const nav        = document.getElementById('navbar');
  const hamburger  = document.querySelector('.nav-hamburger');
  const navLinks   = document.querySelector('.nav-links');

  if (!nav) return;

  // ── Scroll behaviour ──────────────────────────────
  let lastScrollY    = 0;
  let ticking        = false;

  function onScroll() {
    if (!ticking) {
      requestAnimationFrame(() => {
        const sy = window.scrollY;

        // Hide on scroll-down, reveal on scroll-up
        if (sy > lastScrollY && sy > 80) {
          nav.classList.add('nav--hidden');
        } else {
          nav.classList.remove('nav--hidden');
        }

        // Add frosted-glass tint once user has scrolled
        nav.classList.toggle('nav--scrolled', sy > 40);

        lastScrollY = sy;
        ticking     = false;
      });
      ticking = true;
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });

  // Phase 1: nav items are static labels — no section routing yet.
  function openMobileMenu() {
    hamburger?.setAttribute('aria-expanded', 'true');
    hamburger?.classList.add('nav-hamburger--open');
    navLinks?.classList.add('nav-links--open');

    // Animate links in
    gsap.fromTo(
      '.nav-links--open .nav-link',
      { opacity: 0, x: -20 },
      { opacity: 1, x: 0, duration: 0.35, ease: 'power2.out', stagger: 0.06 }
    );
  }

  function closeMobileMenu() {
    hamburger?.setAttribute('aria-expanded', 'false');
    hamburger?.classList.remove('nav-hamburger--open');
    navLinks?.classList.remove('nav-links--open');
  }

  hamburger?.addEventListener('click', () => {
    const isOpen = hamburger.getAttribute('aria-expanded') === 'true';
    isOpen ? closeMobileMenu() : openMobileMenu();
  });

  // Close on outside click
  document.addEventListener('click', (e) => {
    if (
      navLinks?.classList.contains('nav-links--open') &&
      !nav.contains(e.target)
    ) {
      closeMobileMenu();
    }
  });

  // ── Audio Controls ──────────────────────────────────────────
  const muteBtn = document.getElementById('audio-mute-btn');
  if (muteBtn) {
    muteBtn.addEventListener('click', () => {
      audioManager.toggleMute();
      muteBtn.classList.toggle('muted', audioManager.isMuted);
    });
  }

  // ── Section Navigation ──────────────────────────────────────
  const navTargets = {
    'earth-orbit':   0.0,
    'warp-corridor': 0.485,
    'nebula':        0.76,
    'asteroid-belt': 0.865,
    'deep-space':    0.954,
    'black-hole':    0.987
  };

  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      const section = e.currentTarget.dataset.nav;
      if (navTargets[section] !== undefined) {
        // Calculate the target scroll position based on the progress fraction
        const totalScroll = document.body.scrollHeight - window.innerHeight;
        const targetY = navTargets[section] * totalScroll;
        
        // Scroll smoothly to the target position
        window.scrollTo({
          top: targetY,
          behavior: 'smooth'
        });

        // Close mobile menu if it's open
        if (hamburger && hamburger.getAttribute('aria-expanded') === 'true') {
          closeMobileMenu();
        }
      }
    });
  });
}

/**
 * Slides the navbar into view after the loading screen fades.
 * Called from main.js once the scene is ready.
 */
export function showNavbar() {
  gsap.to('#navbar', {
    y:        0,
    opacity:  1,
    duration: 1.0,
    ease:     'power3.out',
    delay:    0.3,
  });
}

/**
 * Phase 2 — switches the active journey section in the navbar.
 * Smooth underline/glow via CSS class transitions.
 *
 * @param {'earth-orbit'|'warp-corridor'|'nebula'|'asteroid-belt'|'black-hole'} section
 */
export function setActiveNavItem(section) {
  const items    = document.querySelectorAll('[data-nav]');
  const bar      = document.getElementById('nav-indicator-bar');
  const navLinks = document.getElementById('nav-links-list');
  if (!items.length) return;

  // Set the dynamic accent color based on the current sector
  const accents = {
    'earth-orbit':   'var(--accent-earth)',
    'warp-corridor': 'var(--accent-warp)',
    'nebula':        'var(--accent-nebula)',
    'asteroid-belt': 'var(--accent-asteroids)',
    'black-hole':    'var(--accent-hole)'
  };
  
  if (accents[section]) {
    document.documentElement.style.setProperty('--sector-accent', accents[section]);
  }

  items.forEach((el) => {
    const id     = el.dataset.nav;
    const active = id === section;

    el.classList.toggle('nav-link--active',   active);
    el.classList.toggle('nav-link--disabled', !active);

    if (active) {
      el.setAttribute('aria-current', 'page');

      // Slide the indicator bar under the active link
      if (bar && navLinks) {
        const listRect = navLinks.getBoundingClientRect();
        const elRect   = el.getBoundingClientRect();
        const leftPx   = elRect.left - listRect.left + 14; // 14 = link padding-left
        const widthPx  = elRect.width - 28;               // subtract both paddings

        gsap.to(bar, {
          left:    leftPx,
          width:   widthPx,
          opacity: 1,
          duration: 0.40,
          ease:    'power2.out',
        });
      }

    } else {
      el.removeAttribute('aria-current');
    }
  });
}
