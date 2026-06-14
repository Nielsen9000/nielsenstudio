/* ==========================================================================
   casefilm.js — the pinned NAS "case film"

   Turns the NAS deliverables into a guided, scroll-driven sequence: the cover,
   the website, the documents and the deck play through ONE fixed frame as you
   scroll, cross-fading with a slight parallax drift. The stage is pinned with
   CSS position:sticky (no DOM pin-spacer, so nothing else can fight it); this
   module only drives the cross-fade on the scroll progress and lights the
   active step on the rail.

   Progressive enhancement: the markup is a plain vertical gallery by default.
   We only switch on the film (.casefilm--on) when motion is allowed, GSAP +
   ScrollTrigger are present, and there's room (desktop). Reduced motion, no-JS,
   a failed CDN load or small screens all keep the simple stacked gallery.
   ========================================================================== */

/**
 * @param {{ reducedMotion: boolean }} opts
 */
export function initCaseFilm({ reducedMotion }) {
  const gsap = window.gsap;
  if (reducedMotion || !gsap || !window.ScrollTrigger) return;

  // Pinned scrubbing is finicky and cramped on phones — keep the simple stacked
  // gallery there. (60rem ≈ 960px: below this the two-column case collapses.)
  if (window.matchMedia("(max-width: 60rem)").matches) return;

  // There can be more than one film on the page (NAS, Royal Nectar, …).
  document.querySelectorAll("[data-casefilm]").forEach((film) => {
    buildFilm(gsap, film);
  });

  // The frame images are lazy, so the page can still be growing when the
  // triggers are first measured — which throws off the scrub (especially for
  // films lower down the page). Recalculate once everything has loaded, and
  // again on full window load, so every film's start/end lines up with its
  // sticky travel.
  const ST = window.ScrollTrigger;
  ST.refresh();
  window.addEventListener("load", () => ST.refresh(), { once: true });
}

/** Wire one film: cross-fade its frames + light its step rail on scroll. */
function buildFilm(gsap, film) {
  const frames = Array.from(film.querySelectorAll("[data-frame]"));
  const steps = Array.from(film.querySelectorAll("[data-step]"));
  if (frames.length < 2) return;

  // Switch the CSS from the stacked fallback to the sticky/stacked film layout.
  film.classList.add("casefilm--on");

  // Initial state: the first frame is shown, the rest are hidden and slightly
  // scaled/offset so they drift in. autoAlpha also toggles visibility, so hidden
  // frames never capture the pointer.
  gsap.set(frames, { autoAlpha: 0, scale: 1.05, yPercent: 3 });
  gsap.set(frames[0], { autoAlpha: 1, scale: 1, yPercent: 0 });
  if (steps[0]) steps[0].classList.add("is-active");

  const HOLD = 0.6; // how long each frame lingers before the next cross-fade
  const FADE = 1.0; // cross-fade length (relative units — scrub maps to scroll)

  const tl = gsap.timeline({
    defaults: { ease: "power1.inOut" },
    scrollTrigger: {
      trigger: film,
      start: "top top", // sticky engages as the section reaches the top
      end: "bottom bottom", // …and releases as its bottom reaches the viewport bottom
      scrub: 0.5,
      onUpdate: (self) => {
        // Light the step matching the current frame. Even quarters track the
        // hold+fade cadence closely enough to feel right.
        const idx = Math.min(
          frames.length - 1,
          Math.floor(self.progress * frames.length)
        );
        steps.forEach((s, i) => s.classList.toggle("is-active", i === idx));
      },
    },
  });

  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1];
    const curr = frames[i];
    tl.to(
      prev,
      { autoAlpha: 0, scale: 0.96, yPercent: -3, duration: FADE },
      "+=" + HOLD
    ).fromTo(
      curr,
      { autoAlpha: 0, scale: 1.05, yPercent: 3 },
      { autoAlpha: 1, scale: 1, yPercent: 0, duration: FADE },
      "<" // cross-fade: incoming starts as the outgoing leaves
    );
  }

  // A final beat so the last frame holds before the stage unpins.
  tl.to({}, { duration: HOLD });
}
