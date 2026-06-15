/* ==========================================================================
   animations.js — GSAP / ScrollTrigger

   Home of the SIGNATURE motion: a weighty fade + short rise, ~0.9s, power3.out,
   line-by-line stagger. It is established here in the hero intro and then reused
   for every [data-reveal] on scroll, so the whole site moves as one.

   GSAP/ScrollTrigger load from CDN as globals (window.gsap / ScrollTrigger).
   ========================================================================== */

// Signature constants — change here and the whole site's motion follows.
const SIGNATURE = {
  duration: 0.9,
  ease: "power3.out",
  y: 24, // matches --reveal-y in tokens.css
  stagger: 0.09,
};

/**
 * @param {{ reducedMotion: boolean, introReady?: Promise<void> }} opts
 */
export function initAnimations({ reducedMotion, introReady }) {
  const gsap = window.gsap;

  // Reduced motion or missing CDN: leave the static, fully-visible page as-is.
  if (reducedMotion || !gsap) return;

  if (window.ScrollTrigger) {
    gsap.registerPlugin(window.ScrollTrigger);
  }

  initHeroIntro(gsap, introReady);
  initHeroExit(gsap);
  revealOnScroll(gsap);
  initLineReveals(gsap);
  initStatementReveal(gsap);
  initProcessTimeline(gsap);
  initHeadingBloom(gsap);
  initBrandDot(gsap);
}

/**
 * Variable-font "bloom": each [data-bloom] section heading starts light (Fraunces
 * wght 300) and gains weight to its resting 600 as it scrolls in — a signature
 * editorial move that hits every section heading. Animates a proxy and writes
 * font-variation-settings (GSAP can't tween the CSS string directly); hands the
 * inline style back on complete so optical-sizing:auto + the CSS weight resume.
 * Independent of the opacity/clip reveals, so it layers cleanly on top.
 */
function initHeadingBloom(gsap) {
  if (!window.ScrollTrigger) return;

  document.querySelectorAll("[data-bloom]").forEach((el) => {
    // Bloom up to the heading's OWN resting weight (some are semibold 600,
    // the intro/about statements are lighter) so handing the style back to CSS
    // on complete never snaps.
    const end = parseInt(getComputedStyle(el).fontWeight, 10) || 600;
    const proxy = { w: 300 };
    el.style.fontVariationSettings = '"wght" 300';
    gsap.to(proxy, {
      w: end,
      duration: 1.2,
      ease: "power2.out",
      scrollTrigger: { trigger: el, start: "top 85%", once: true },
      onUpdate() {
        el.style.fontVariationSettings = '"wght" ' + Math.round(proxy.w);
      },
      onComplete() {
        el.style.fontVariationSettings = ""; // back to CSS (weight + opsz auto)
      },
    });
  });
}

/**
 * The wordmark's accent period pops in just after the brand settles — a small
 * "landing" detail, not a permanent effect. The brand text itself fades/rises
 * via the header reveal stagger; this only adds the dot's overshoot. CSS hides
 * the dot (html.is-ready .brand-dot) until this tween reveals it.
 */
function initBrandDot(gsap) {
  const dot = document.querySelector(".brand-dot");
  if (!dot) return;

  gsap.to(dot, {
    opacity: 1,
    scale: 1,
    duration: 0.45,
    ease: "back.out(3)", // small overshoot — the dot lands and settles
    delay: 0.95, // after the wordmark has revealed in the header stagger
  });
}

/* The intro background used to run a scrub-driven parallax, but the smoke video
   already supplies the motion. Transforming that filtered, always-playing video
   layer on every scroll frame just cost frames for no real gain, so it's gone. */

/**
 * The hero intro — plays on load, above the fold. This is where the signature
 * movement is defined; everything else echoes it. The 3D canvas fades in
 * underneath the text so the words land first, then the material resolves.
 */
function initHeroIntro(gsap, introReady) {
  const hero = document.querySelector("[data-hero-intro]");
  if (!hero) return;

  const eyebrow = hero.querySelector(".eyebrow");
  const title = hero.querySelector(".hero__title");
  const lead = hero.querySelector(".lead");

  // Split the headline into per-character spans so it can TYPE in (the "builds
  // up" entrance). CSS hid the title as a [data-reveal]; reveal the block itself
  // but keep the characters hidden until the timeline types them. aria-label
  // preserves the full heading for screen readers despite the per-char spans.
  const chars = title ? splitToChars(title) : [];
  if (title && chars.length) {
    title.setAttribute("aria-label", title.textContent.replace(/\s+/g, " ").trim());
    gsap.set(title, { opacity: 1, y: 0 });
    gsap.set(chars, { opacity: 0 });
  }

  // Built PAUSED — the entrance curtain (preloader) plays it once it lifts, so
  // the headline builds as the hero slides into view rather than behind the
  // curtain. If there's no curtain (it resolves instantly / is absent), this
  // still plays right away.
  const tl = gsap.timeline({
    paused: true,
    defaults: { ease: SIGNATURE.ease, duration: SIGNATURE.duration },
  });

  // Eyebrow first, then the headline reveals character by character — a slow,
  // soft cascade (each char fades over 0.25s, overlapping the next) for a
  // cinematic build rather than a hard typewriter. Then the lead settles in.
  if (eyebrow) tl.to(eyebrow, { opacity: 1, y: 0 });
  if (chars.length) {
    tl.to(chars, { opacity: 1, duration: 0.25, stagger: 0.045, ease: "power2.out" }, 0.2);
  }
  if (lead) tl.to(lead, { opacity: 1, y: 0 }, ">-0.3");

  // The 3D object is intentionally NOT animated in — it's present from the start
  // (renders as soon as Three.js is ready) and just spins calmly while the text
  // types in. No fade, so nothing "pops" or rushes in.

  const start = () => tl.play();
  if (introReady && typeof introReady.then === "function") {
    introReady.then(start);
  } else {
    start();
  }
}

/**
 * Leaving the hero is choreographed, not just scrolled: as the section scrolls
 * away the 3D object drifts up and dissolves while the headline block parallaxes
 * faster, so the hero "lifts off" into the Studio section below. Pure
 * transform/opacity, scrubbed to the scroll. The 3D loop is already paused once
 * the hero leaves view (IntersectionObserver in hero3d.js), so fading the canvas
 * out costs nothing extra.
 */
function initHeroExit(gsap) {
  if (!window.ScrollTrigger) return;

  const hero = document.querySelector(".hero");
  if (!hero) return;
  const canvas = hero.querySelector(".hero__canvas");
  const content = hero.querySelector(".hero__content");

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: hero,
      start: "top top",
      end: "bottom top",
      scrub: 0.6,
    },
  });

  // The object lifts + dissolves; the text rises faster for depth (parallax).
  if (canvas) {
    tl.to(canvas, { yPercent: -12, scale: 0.9, opacity: 0, ease: "none" }, 0);
  }
  if (content) {
    tl.to(content, { yPercent: -34, opacity: 0, ease: "none" }, 0);
  }
}

/**
 * Wrap every visible character of an element in its own <span> (whitespace is
 * left as plain text nodes so words still wrap normally). Recurses into child
 * elements — e.g. the headline's <span class="accent"> — so those characters
 * keep their colour. Returns the flat list of char spans, in order.
 */
function splitToChars(root) {
  const chars = [];
  const process = (node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const ch of child.textContent) {
          if (ch === " " || ch === "\n" || ch === "\t") {
            frag.appendChild(document.createTextNode(ch));
          } else {
            const span = document.createElement("span");
            span.className = "hero__char";
            span.textContent = ch;
            chars.push(span);
            frag.appendChild(span);
          }
        }
        node.replaceChild(frag, child);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        process(child); // keep the element (e.g. .accent) and split its text
      }
    }
  };
  process(root);
  return chars;
}

/**
 * Every [data-reveal] outside the hero replays the signature movement as it
 * enters the viewport. A parent [data-reveal-stagger] staggers its children
 * (line-by-line text reveals); standalone elements reveal on their own.
 */
function revealOnScroll(gsap) {
  if (!window.ScrollTrigger) return;

  // Grouped (staggered) reveals — but never the hero, which plays on load.
  const groups = document.querySelectorAll(
    "[data-reveal-stagger]:not([data-hero-intro])"
  );
  groups.forEach((group) => {
    const items = group.querySelectorAll("[data-reveal]");
    // Optional per-group overrides (data-reveal-duration / data-reveal-gap) for a
    // slower, more deliberate cascade; otherwise the shared signature timing.
    const duration =
      parseFloat(group.dataset.revealDuration) || SIGNATURE.duration;
    const stagger = parseFloat(group.dataset.revealGap) || SIGNATURE.stagger;
    gsap.to(items, {
      opacity: 1,
      y: 0,
      duration,
      ease: SIGNATURE.ease,
      stagger,
      scrollTrigger: { trigger: group, start: "top 80%", once: true },
    });
  });

  // Standalone reveals: any [data-reveal] not inside a stagger group or hero.
  const singles = document.querySelectorAll(
    "[data-reveal]:not([data-reveal-stagger] [data-reveal]):not([data-hero-intro] [data-reveal])"
  );
  singles.forEach((el) => {
    gsap.to(el, {
      opacity: 1,
      y: 0,
      duration: SIGNATURE.duration,
      ease: SIGNATURE.ease,
      scrollTrigger: { trigger: el, start: "top 85%", once: true },
    });
  });
}

/**
 * Line reveals: [data-reveal-wipe] elements rise into view a LINE AT A TIME —
 * each line lifts up from behind a mask with a small stagger, instead of the
 * old flat left→right wipe. One coherent technique, but with internal rhythm so
 * it never reads as "the same sweep again".
 *
 * Implemented with a responsive line splitter (splitIntoLines): words are
 * measured at their real wrap points and grouped into lines, each wrapped in an
 * overflow-clipped .reveal-line whose inner is translated. Runs after fonts are
 * ready so the line breaks are measured against the final typography.
 */
function initLineReveals(gsap) {
  if (!window.ScrollTrigger) return;

  const run = () => {
    document.querySelectorAll("[data-reveal-wipe]").forEach((el) => {
      const inners = splitIntoLines(el);
      if (!inners.length) {
        gsap.set(el, { opacity: 1 });
        return;
      }
      gsap.set(el, { opacity: 1 }); // container visible; lines hide via the mask
      gsap.set(inners, { yPercent: 115, opacity: 0 });
      gsap.to(inners, {
        yPercent: 0,
        opacity: 1,
        duration: 0.9,
        ease: "power3.out",
        stagger: 0.09,
        scrollTrigger: { trigger: el, start: "top 85%", once: true },
      });
    });
    if (window.ScrollTrigger.refresh) window.ScrollTrigger.refresh();
  };

  // Measure against the real fonts so wrap points (and thus lines) are correct.
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(run);
  } else {
    run();
  }
}

/**
 * Process timeline (About "How I work"): draws a hairline down through the steps
 * as the section scrolls, lighting each node + number the moment the line
 * reaches it. The rail track + accent fill are created here; positions are
 * measured from layout (offsetTop, so the reveal transforms don't skew them) and
 * re-measured on refresh. Adds .is-animated so the CSS swaps from the static
 * "complete" fallback (no-JS / reduced motion) to the draw-on-scroll behaviour.
 */
function initProcessTimeline(gsap) {
  if (!window.ScrollTrigger) return;
  const list = document.querySelector(".about__steps");
  if (!list) return;
  const steps = Array.from(list.querySelectorAll(".about__step"));
  if (steps.length < 2) return;
  const bodies = steps.map((s) => s.querySelector("[data-step-reveal]"));

  list.classList.add("is-animated");
  gsap.set(bodies.filter(Boolean), { opacity: 0, y: 18 });

  const rail = document.createElement("span");
  rail.className = "about__rail";
  rail.setAttribute("aria-hidden", "true");
  const fill = document.createElement("span");
  fill.className = "about__rail-fill";
  rail.appendChild(fill);
  list.appendChild(rail);

  // Measure node centres from layout (offset*, unaffected by any transform) and
  // span the rail from the first node to the last. Each step stores its fraction
  // along the rail so the scrub knows when to light it.
  const layout = () => {
    const centers = steps.map((s) => {
      const num = s.querySelector(".about__step-num");
      const c = num.offsetTop + num.offsetHeight / 2;
      const dot = s.querySelector(".about__step-dot");
      if (dot) dot.style.top = c + "px";
      return s.offsetTop + c;
    });
    const top = centers[0];
    const span = centers[centers.length - 1] - top || 1;
    rail.style.top = top + "px";
    rail.style.height = span + "px";
    steps.forEach((s, i) => (s._frac = (centers[i] - top) / span));
  };
  layout();

  gsap.set(fill, { scaleY: 0, transformOrigin: "top center" });

  // One trigger PER STEP — fired once when that step scrolls up to a fixed line.
  // Each event: light the node, grow the rail down to it, and rise the text in.
  // Because each step has its own trigger, they come in strictly 1→4 as you
  // scroll, and always while the step is comfortably in view (not before the
  // section, not after you've scrolled past it).
  steps.forEach((s, i) => {
    window.ScrollTrigger.create({
      trigger: s,
      start: "top 78%",
      once: true,
      onEnter: () => {
        s.classList.add("is-active");
        if (bodies[i]) {
          gsap.to(bodies[i], {
            opacity: 1,
            y: 0,
            duration: 0.7,
            ease: "power3.out",
            overwrite: true,
          });
        }
        // Grow the accent fill down to this node (frac 0 for the first → none).
        gsap.to(fill, {
          scaleY: s._frac,
          duration: 0.7,
          ease: "power2.out",
          overwrite: true,
        });
      },
    });
  });

  // Re-measure node positions + the rail span whenever ScrollTrigger refreshes
  // (resize, font load, etc.).
  window.ScrollTrigger.addEventListener("refresh", layout);
  window.ScrollTrigger.refresh();
}

/**
 * Statement reveal: a richer single-element entrance for the smoke-filled Studio
 * heading — it rises, settles (a touch of scale) and resolves from a soft blur.
 * Whole-element transforms/filters, so its background-clip:text smoke fill stays
 * intact (unlike the line-split masks). Pairs with the weight bloom on the same
 * element.
 */
function initStatementReveal(gsap) {
  if (!window.ScrollTrigger) return;

  document.querySelectorAll("[data-reveal-statement]").forEach((el) => {
    gsap.set(el, { opacity: 0, y: 40, scale: 0.97, filter: "blur(12px)" });
    gsap.to(el, {
      opacity: 1,
      y: 0,
      scale: 1,
      filter: "blur(0px)",
      duration: 1.3,
      ease: "power3.out",
      scrollTrigger: { trigger: el, start: "top 85%", once: true },
    });
  });
}

/**
 * Split an element's text into per-line wrappers at the browser's real wrap
 * points. Returns the array of .reveal-line__inner nodes to animate. Inline
 * accent spans keep their colour: their class is carried onto the word spans.
 */
function splitIntoLines(el) {
  // 1) Flatten to word spans (+ single spaces), inheriting any colour class.
  const frag = document.createDocumentFragment();
  let first = true;
  const addWord = (text, cls) => {
    if (!first) frag.appendChild(document.createTextNode(" "));
    first = false;
    const s = document.createElement("span");
    s.className = cls ? "rw " + cls : "rw";
    s.textContent = text;
    frag.appendChild(s);
  };
  const walk = (node, cls) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        child.textContent
          .split(/\s+/)
          .filter(Boolean)
          .forEach((w) => addWord(w, cls));
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const cn = child.getAttribute("class");
        walk(child, cn ? (cls ? cls + " " + cn : cn) : cls);
      }
    });
  };
  walk(el, "");
  el.textContent = "";
  el.appendChild(frag);

  // 2) Measure each word's top and group consecutive words into lines. Measure
  // at the RESTING weight: initHeadingBloom may have pinned wght 300 on the
  // bloom headings, which would wrap differently from the final weight. Clear
  // the inline variation setting for the measure, then restore it.
  const savedFVS = el.style.fontVariationSettings;
  el.style.fontVariationSettings = "";
  const words = Array.from(el.querySelectorAll(".rw"));
  if (!words.length) {
    el.style.fontVariationSettings = savedFVS;
    return [];
  }
  const lines = [];
  let top = null;
  let cur = null;
  words.forEach((w) => {
    const t = Math.round(w.getBoundingClientRect().top);
    if (top === null || Math.abs(t - top) > 2) {
      cur = [];
      lines.push(cur);
      top = t;
    }
    cur.push(w);
  });
  el.style.fontVariationSettings = savedFVS;

  // 3) Rebuild as masked lines.
  el.textContent = "";
  const inners = [];
  lines.forEach((group) => {
    const line = document.createElement("span");
    line.className = "reveal-line";
    const inner = document.createElement("span");
    inner.className = "reveal-line__inner";
    group.forEach((w, i) => {
      if (i) inner.appendChild(document.createTextNode(" "));
      inner.appendChild(w);
    });
    line.appendChild(inner);
    el.appendChild(line);
    inners.push(inner);
  });
  return inners;
}
