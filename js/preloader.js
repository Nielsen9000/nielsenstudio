/* ==========================================================================
   preloader.js — the entrance curtain

   A short branded "curtain up" that masks first paint / font load, counts
   0→100, then lifts and hands off to the hero intro. Deliberately driven by
   rAF + CSS (NOT GSAP) so the curtain is robust even if the animation library
   fails to load — it must never trap the page behind itself.

   Coordination: the <head> arms `html.intro` before first paint (JS + motion
   only). initPreloader returns a Promise that resolves the moment the curtain
   starts lifting, which animations.js awaits before playing the hero type-in —
   so the headline builds as the hero slides into view, not behind the curtain.
   Reduced-motion / no-JS never reach here with .intro set, so they resolve
   instantly and see the static page.
   ========================================================================== */

const COUNT_MS = 1100; // count 0→100 before the lift
const HOLD_MS = 180; // a beat at 100 before the curtain rises
const SAFETY_MS = 4000; // absolute backstop: never stay curtained longer

/**
 * @param {{ reducedMotion: boolean }} opts
 * @returns {Promise<void>} resolves when the hero intro may begin.
 */
export function initPreloader({ reducedMotion }) {
  const root = document.documentElement;
  const el = document.querySelector("[data-preloader]");

  // No curtain for reduced-motion / no-JS (html.intro was never armed), or if
  // the markup is absent — resolve immediately and clean up any stray state.
  if (reducedMotion || !el || !root.classList.contains("intro")) {
    if (el) el.remove();
    root.classList.remove("intro");
    return Promise.resolve();
  }

  const countEl = el.querySelector("[data-preloader-count]");
  const fillEl = el.querySelector("[data-preloader-fill]");

  return new Promise((resolve) => {
    let settled = false;

    // Lift the curtain and resolve. Called once — by the counter finishing or
    // by the safety timeout, whichever comes first.
    const lift = () => {
      if (settled) return;
      settled = true;

      el.classList.add("is-leaving"); // CSS transitions the panel up + fades it
      root.classList.remove("intro"); // un-gate anything keyed on the curtain

      // Resolve now so the hero intro overlaps the rising curtain.
      resolve();

      // Remove the node once it's off-screen; setTimeout backs up transitionend
      // in case the transition is interrupted and never fires.
      const remove = () => el.remove();
      el.addEventListener("transitionend", remove, { once: true });
      setTimeout(remove, 1200);
    };

    // rAF-driven 0→100 count + rail fill. eased so it decelerates into 100.
    let start = null;
    const tick = (t) => {
      if (start === null) start = t;
      const p = Math.min((t - start) / COUNT_MS, 1);
      const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
      if (countEl) countEl.textContent = String(Math.round(eased * 100));
      if (fillEl) fillEl.style.transform = "scaleX(" + eased + ")";
      if (p < 1) requestAnimationFrame(tick);
      else setTimeout(lift, HOLD_MS);
    };
    requestAnimationFrame(tick);

    // Backstop: if the rAF loop is starved (background tab on load, etc.), the
    // page must still reveal itself.
    setTimeout(lift, SAFETY_MS);
  });
}
