import { gsap } from 'https://esm.sh/gsap@3.12.5';
import { ScrollTrigger } from 'https://esm.sh/gsap@3.12.5/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

// GSAP is the ONLY system animating reveals (no CSS opacity/transform on .reveal),
// and it is the ONLY driver of lenis.raf().
export function initGSAP(lenis) {
  if (lenis) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  const api = { refresh: () => ScrollTrigger.refresh() };
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return api;

  // Hero intro (plays once)
  const clear = 'opacity,transform';
  gsap
    .timeline({ defaults: { ease: 'power3.out' }, delay: 0.1 })
    .from('.hero-title', { y: 40, opacity: 0, duration: 1, clearProps: clear })
    .from('.hero-sub', { y: 30, opacity: 0, duration: 0.9, clearProps: clear }, '-=0.7')
    .from('.hero-actions', { y: 30, opacity: 0, duration: 0.8, clearProps: clear }, '-=0.6');

  // Scroll reveals: one-shot (never reversed), so nothing can get stuck half-hidden,
  // and inline styles are cleared afterwards so CSS hover transforms work again.
  const targets = gsap.utils.toArray('.reveal');
  gsap.set(targets, { opacity: 0, y: 40 });
  ScrollTrigger.batch(targets, {
    start: 'top 90%',
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, {
        opacity: 1,
        y: 0,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.08,
        overwrite: true,
        clearProps: clear,
      }),
  });

  return api;
}
