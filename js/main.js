/* ==========================================================================
   main.js — Entry point
   Boots the site: detects motion preference, then wires up modules.
   Loaded as a module (see index.html). Each feature lives in its own file
   and exports an init() that is safe to call once on a ready DOM.
   ========================================================================== */

import { initPreloader } from "./preloader.js";
import { initAnimations } from "./animations.js";
import { initCaseFilm } from "./casefilm.js";
import { initHero3D } from "./hero3d.js";
import { initFigure3D } from "./figure3d.js";
import { initPricing } from "./pricing.js";
import { initCursor } from "./cursor.js";
import { initMagnetic } from "./magnetic.js";
import { initContact } from "./contact.js";
import { initMediaFallback, initBackgroundVideos } from "./media.js";
import { initNav, initHeader, initMobileMenu } from "./nav.js";
import { initLightbox } from "./lightbox.js";

/* Single source of truth for "may we animate?".
   Read live so a user toggling the OS setting is respected on next load.     */
export const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;

function boot() {
  const root = document.documentElement;

  /* Gate the signature reveal: only hide-then-animate when motion is allowed.
     Without this class, [data-reveal] content stays visible (see sections.css)
     so reduced-motion and no-JS users get a complete, static page.           */
  if (!prefersReducedMotion) {
    root.classList.add("is-ready");
  }

  /* The entrance curtain. Resolves immediately for reduced-motion / no-JS; for
     everyone else it lifts after its count, and the hero intro awaits it so the
     headline builds as the hero slides into view. */
  const introReady = initPreloader({ reducedMotion: prefersReducedMotion });

  /* Each init is defensive: it no-ops if its target isn't on the page or if
     its dependency (GSAP / Three.js) failed to load from the CDN.            */
  initMediaFallback(); // independent of motion — always run
  initBackgroundVideos(); // play hero/intro loops when they scroll into view
  initLightbox(); // click a document cover to enlarge it (motion-independent)
  initNav(); // scroll-spy: highlight the current section's nav link
  initHeader(); // frosted-glass header once the page scrolls past the top
  initMobileMenu(); // hamburger → full-screen menu on small screens
  initAnimations({ reducedMotion: prefersReducedMotion, introReady });
  initCaseFilm({ reducedMotion: prefersReducedMotion }); // pinned NAS case film
  initHero3D({ reducedMotion: prefersReducedMotion });
  initFigure3D({ reducedMotion: prefersReducedMotion }); // posable About figure
  initPricing({ reducedMotion: prefersReducedMotion }); // tilt + count-up
  initCursor({ reducedMotion: prefersReducedMotion }); // custom contextual cursor
  initMagnetic({ reducedMotion: prefersReducedMotion });
  initContact();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
