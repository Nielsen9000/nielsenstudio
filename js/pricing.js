/* ==========================================================================
   pricing.js — Services tier interactions

   Two small "wow" moments for the otherwise-flat pricing section:
   1) Prices COUNT UP from zero as the cards scroll in (GSAP, scroll-triggered).
   2) Each card TILTS in 3D toward the cursor with a burnt-orange glow raking
      across it — echoing the metal material language of the 3D objects.

   Guardrails: count-up + tilt are skipped under prefers-reduced-motion; the
   tilt is desktop/fine-pointer only (no awkward tilt on touch). Transform-only,
   so it stays on the compositor.
   ========================================================================== */

const MAX_TILT = 6; // degrees of rotation at the card's edge

/**
 * @param {{ reducedMotion: boolean }} opts
 */
export function initPricing({ reducedMotion }) {
  const cards = document.querySelectorAll(".pricing__card");
  if (!cards.length) return;

  if (reducedMotion) return; // leave the static, fully-formed cards as-is

  // --- Price count-up (scroll-driven) -----------------------------------
  const gsap = window.gsap;
  if (gsap && window.ScrollTrigger) {
    document.querySelectorAll(".pricing__amount").forEach((el) => {
      const target = parseInt(el.textContent.replace(/[^\d]/g, ""), 10);
      if (!target) return;
      const obj = { v: 0 };
      el.textContent = "0";
      gsap.to(obj, {
        v: target,
        duration: 1.4,
        ease: "power2.out",
        scrollTrigger: { trigger: el, start: "top 90%", once: true },
        onUpdate() {
          el.textContent = Math.round(obj.v).toLocaleString("en-US");
        },
        onComplete() {
          el.textContent = target.toLocaleString("en-US");
        },
      });
    });
  }

  // --- 3D tilt + cursor glow (desktop fine-pointer only) ----------------
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  cards.forEach((card) => {
    function onMove(e) {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width; // 0..1 across the card
      const py = (e.clientY - r.top) / r.height;
      const rx = (0.5 - py) * 2 * MAX_TILT; // tilt top back when cursor is high
      const ry = (px - 0.5) * 2 * MAX_TILT;
      card.style.transform =
        "perspective(900px) rotateX(" +
        rx.toFixed(2) +
        "deg) rotateY(" +
        ry.toFixed(2) +
        "deg) translateZ(6px)";
      // Glow follows the cursor (CSS reads --mx/--my).
      card.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
      card.style.setProperty("--my", (py * 100).toFixed(1) + "%");
    }
    function onEnter() {
      card.classList.add("is-tilting");
    }
    function onLeave() {
      card.classList.remove("is-tilting");
      card.style.transform = ""; // eases back via the CSS transition
    }
    card.addEventListener("pointerenter", onEnter);
    card.addEventListener("pointermove", onMove);
    card.addEventListener("pointerleave", onLeave);
  });
}
