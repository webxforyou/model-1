import Lenis from 'https://esm.sh/lenis@1.1.20';

// Creates the Lenis instance only. It does NOT run its own requestAnimationFrame loop:
// gsap.js drives lenis.raf() from gsap.ticker so Lenis and ScrollTrigger share one clock.
export function initLenis() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  return new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    orientation: 'vertical',
    gestureOrientation: 'vertical',
    smoothWheel: true,
    wheelMultiplier: 1,
    touchMultiplier: 2,
  });
}

// Fallback used ONLY when GSAP failed to load (so smooth scroll still works).
export function startStandaloneLoop(lenis) {
  let id = requestAnimationFrame(function loop(time) {
    lenis.raf(time);
    id = requestAnimationFrame(loop);
  });
  return () => cancelAnimationFrame(id);
}
