// =====================================================================
// choreography.js — every scroll-linked and reveal motion in one place.
//
// Principles (see README "Motion"):
//  • One entrance per container: a section's heading is the lead; its cards
//    are support and arrive in a short, non-uniform wave (40–90 ms gaps that
//    shrink), never a metronome.
//  • Scroll-scrubbed scenes follow the wheel 1:1 (Lenis smooths the input),
//    so nothing plays "on its own" while the user scrolls.
//  • Transform + opacity only; WebGL scenes pause when off-screen.
//  • prefers-reduced-motion: everything is shown immediately, no movement.
// =====================================================================
const EASE_OUT = "power4.out";   // ≈ cubic-bezier(0.23, 1, 0.32, 1)
const EASE_IN_OUT = "power3.inOut";

/** Delays that shrink along the group so the wave reads as organic. */
const wave = (n, first = 0.09, last = 0.04) => (i) => {
  let t = 0; for (let k = 0; k < i; k++) t += first + (last - first) * (k / Math.max(1, n - 1)); return t;
};

export function initChoreography({ grid, reduced }) {
  const gsap = window.gsap, ST = window.ScrollTrigger;
  if (!gsap || !ST || reduced) { grid.setIntro(1); return; }
  const wide = matchMedia("(min-width: 921px)").matches;
  const $ = (s) => document.querySelector(s);

  // ---------------------------------------------------------------- scroll progress line in the nav
  gsap.to(".nav__progress", { scaleX: 1, ease: "none", scrollTrigger: { trigger: document.body, start: "top top", end: "bottom bottom", scrub: 0.3 } });

  // ---------------------------------------------------------------- hero: layers separate in depth as you leave it
  // (uses y in px; the intro animates yPercent, and GSAP keeps the two separate)
  const vh = (f) => () => innerHeight * f;
  gsap.timeline({ scrollTrigger: { trigger: "#hero", start: "top top", end: "bottom top", scrub: true, invalidateOnRefresh: true } })
    .fromTo("#heroStage .hl--back", { y: 0 }, { y: vh(0.12), ease: "none" }, 0)
    .fromTo("#heroStage .hl--word", { y: 0 }, { y: vh(0.22), ease: "none" }, 0)
    .fromTo("#heroStage .hl--mid", { y: 0 }, { y: vh(-0.04), ease: "none" }, 0)
    .fromTo("#heroStage .hl--front", { y: 0 }, { y: vh(-0.16), ease: "none" }, 0)
    .fromTo(".hero__ui", { y: 0 }, { y: vh(0.1), ease: "none" }, 0);

  // ---------------------------------------------------------------- section heads: the lead of each section
  document.querySelectorAll("[data-reveal]").forEach((el) => {
    const kids = el.matches(".section__head") ? el.querySelectorAll(".eyebrow, .h2, .lede") : [el];
    gsap.from(kids, {
      y: (i) => [18, 42, 22][i] ?? 30, opacity: 0, duration: 1.1, ease: EASE_OUT,
      stagger: wave(kids.length, 0.08, 0.05),
      scrollTrigger: { trigger: el, start: "top 86%", once: true },
    });
  });

  // ---------------------------------------------------------------- team: two cards, the first leads
  gsap.from("#teamGrid .member", {
    y: (i) => (i ? 70 : 90), opacity: 0, rotateX: 8, transformPerspective: 900, transformOrigin: "50% 100%",
    duration: 1.3, ease: EASE_OUT, stagger: 0.12,
    scrollTrigger: { trigger: "#teamGrid", start: "top 85%", once: true },
  });
  gsap.from("#teamGrid .idc__photo", { scale: 0.86, opacity: 0, duration: 1.1, ease: EASE_OUT, stagger: 0.12, delay: 0.25, scrollTrigger: { trigger: "#teamGrid", start: "top 85%", once: true } });

  // ---------------------------------------------------------------- grid: aerial → orbit, pinned on desktop
  if (wide) {
    ST.create({ trigger: "#grid", start: "top bottom", end: "top top", scrub: 1, onUpdate: (s) => grid.setIntro(s.progress * 0.55) });
    const tl = gsap.timeline({ scrollTrigger: { trigger: "#grid", start: "top top", end: "+=80%", pin: true, scrub: 1, anticipatePin: 1, onUpdate: (s) => grid.setIntro(0.55 + s.progress * 0.45) } });
    tl.from(".grid3d__overlay .section__head > *", { y: 40, opacity: 0, ease: "none", duration: 0.4, stagger: 0.06 }, 0.05)
      .from("#zoneChips .chip", { y: 16, opacity: 0, ease: "none", duration: 0.3, stagger: 0.05 }, 0.35)
      .from(".grid3d__hint", { opacity: 0, ease: "none", duration: 0.2 }, 0.7)
      .from(".grid3d__labels", { opacity: 0, ease: "none", duration: 0.3 }, 0.55);
  } else {
    grid.setIntro(1);
  }

  // ---------------------------------------------------------------- intelligence centre
  const intel = { trigger: ".intel__layout", start: "top 80%", once: true };
  gsap.from(".intel__core", { scale: 0.9, opacity: 0, duration: 1.2, ease: EASE_OUT, scrollTrigger: intel });
  gsap.from(".intel__peak", { x: 60, opacity: 0, duration: 1.1, ease: EASE_OUT, delay: 0.08, scrollTrigger: intel });
  const stats = gsap.utils.toArray(".intel__stats .stat");
  gsap.from(stats, { y: 34, opacity: 0, duration: 0.9, ease: EASE_OUT, delay: 0.16, stagger: wave(stats.length, 0.07, 0.035), scrollTrigger: intel });
  gsap.from(".intel__bars", { y: 50, opacity: 0, duration: 1.1, ease: EASE_OUT, scrollTrigger: { trigger: ".intel__bars", start: "top 88%", once: true } });
  // the holographic room drifts slower than the page (depth)
  gsap.fromTo("#roomCanvas", { yPercent: -8 }, { yPercent: 8, ease: "none", scrollTrigger: { trigger: "#intelligence", start: "top bottom", end: "bottom top", scrub: true } });

  // ---------------------------------------------------------------- operations: wave from the centre of the grid
  gsap.from("#opsGrid .op-card", {
    y: 46, opacity: 0, scale: 0.96, duration: 1, ease: EASE_OUT,
    stagger: { each: 0.06, from: "center", grid: "auto", ease: "power2.in" },
    scrollTrigger: { trigger: "#opsGrid", start: "top 84%", once: true },
  });

  // ---------------------------------------------------------------- VOLT: the robot rises into frame with the scroll
  gsap.fromTo(".volt__stage", { yPercent: 14, scale: 0.92 }, { yPercent: -4, scale: 1, ease: "none", scrollTrigger: { trigger: "#volt", start: "top bottom", end: "center center", scrub: true } });
  gsap.from(".holo", { y: 60, opacity: 0, duration: 1.2, ease: EASE_OUT, scrollTrigger: { trigger: ".holo", start: "top 88%", once: true } });

  // ---------------------------------------------------------------- footer wordmark opens up as it arrives
  gsap.fromTo(".footer__word", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", ease: "none", scrollTrigger: { trigger: ".footer", start: "top bottom", end: "bottom bottom", scrub: true } });

  setTimeout(() => ST.refresh(), 300);
  void EASE_IN_OUT; void $;
}
