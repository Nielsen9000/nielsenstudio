/* ==========================================================================
   cursor.js — custom contextual cursor

   Replaces the native pointer (desktop, fine-pointer only) with a small accent
   ring that eases toward the cursor and REACTS to what it's over: it grows over
   links/buttons, and shows a label over the interactive 3D objects ("Drag" on
   the hero, "Grab" on the About figure). Over text fields it hides so the native
   caret takes back over.

   Guardrails: fine-pointer only, and skipped entirely under prefers-reduced-
   motion (those users keep the native cursor). Purely visual — aria-hidden,
   pointer-events:none — so keyboard users and AT are unaffected.
   ========================================================================== */

/**
 * @param {{ reducedMotion: boolean }} opts
 */
export function initCursor({ reducedMotion }) {
  if (reducedMotion) return;
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  const root = document.documentElement;
  const el = document.createElement("div");
  el.className = "cursor";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML =
    '<span class="cursor__ring"><span class="cursor__label"></span></span>';
  document.body.appendChild(el);
  root.classList.add("has-cursor"); // CSS hides the native cursor

  const label = el.querySelector(".cursor__label");

  // What the cursor reacts to. First match wins (most specific first). The
  // scroll films get their own, smaller grow (is-scroll).
  const HANDLES = [
    { sel: "input, textarea, select", cls: "is-text" },
    { sel: "[data-figure-canvas]", cls: "is-grab", text: "Grab" },
    { sel: "[data-hero-canvas]", cls: "is-drag", text: "Drag" },
    { sel: "[data-casefilm], [data-frame]", cls: "is-scroll" },
    {
      sel: "a, button, [data-magnetic], .pricing__card, .pricing__cta, .case__live-link",
      cls: "is-hover",
    },
  ];
  const STATES = ["is-text", "is-grab", "is-drag", "is-scroll", "is-hover"];
  const DEFAULT_ACCENT = getComputedStyle(root).getPropertyValue("--accent").trim();

  let tx = window.innerWidth / 2;
  let ty = window.innerHeight / 2;
  let cx = tx;
  let cy = ty;
  let visible = false;

  window.addEventListener(
    "pointermove",
    (e) => {
      tx = e.clientX;
      ty = e.clientY;
      if (!visible) {
        visible = true;
        el.classList.add("is-visible");
      }
    },
    { passive: true }
  );

  // Classify whatever is hovered (pointerover bubbles, so this fires on change).
  document.addEventListener("pointerover", (e) => {
    el.classList.remove(...STATES);
    label.textContent = "";
    for (const h of HANDLES) {
      if (e.target.closest(h.sel)) {
        el.classList.add(h.cls);
        if (h.text) label.textContent = h.text;
        break;
      }
    }
    // Tint the cursor with the hovered element's SCOPED accent — cyan inside the
    // NAS case, gold inside Royal Nectar, the global orange everywhere else.
    const accent =
      getComputedStyle(e.target).getPropertyValue("--accent").trim() ||
      DEFAULT_ACCENT;
    el.style.setProperty("--cursor-accent", accent);
  });

  // Hide when the pointer leaves the window entirely.
  document.addEventListener("mouseleave", () => {
    visible = false;
    el.classList.remove("is-visible");
  });

  function loop() {
    cx += (tx - cx) * 0.22;
    cy += (ty - cy) * 0.22;
    el.style.transform = "translate3d(" + cx + "px," + cy + "px,0)";
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
