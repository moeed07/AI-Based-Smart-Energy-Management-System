// =====================================================================
// hero.js — the layered cinematic opening (~7.3 s), then a live loop.
//   1. Blast doors part at a glowing seam.
//   2. An overhead shot of the grid tilts up and away, revealing a
//      stormy night skyline (sky + city layers rise into place).
//   3. ENERGYMIND rises letter by letter between the sky and the city,
//      so the skyline cuts into it; lightning keeps striking it.
//   4. Two figures at a glass control-room railing rise into frame,
//      their heads overlapping the word.
//   Live: rain, sky flashes, pointer parallax across the four layers.
// Layers are plain images in assets/hero/; generated layers (back.webp,
// mid.png, front.png, overhead.webp, doors.webp) replace the stock
// placeholders automatically — see tools/prepare_hero_layers.py.
// =====================================================================
import { store, summary, util, round } from "./api.js";
import { sound } from "./sound.js";

const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LOW = matchMedia("(max-width: 920px)").matches;
const $ = (s) => document.querySelector(s);
const E = "power4.out", EIO = "power3.inOut";

/** Load the generated layer if it exists, else the placeholder. Resolves either way. */
function loadLayer(img, sources) {
  return new Promise((resolve) => {
    const tryAt = (i) => {
      if (i >= sources.length) return resolve(false);
      img.onload = () => resolve(sources[i]);
      img.onerror = () => tryAt(i + 1);
      img.src = sources[i];
    };
    tryAt(0);
  });
}

// ------------------------------------------------------------------ rain + sky lightning (2D canvas)
class Rain {
  constructor(canvas, flash, back) {
    this.c = canvas; this.g = canvas.getContext("2d"); this.flash = flash; this.back = back;
    this.drops = []; this.bolts = []; this.on = false; this.next = 2500;
    new ResizeObserver(() => this.resize()).observe(canvas); this.resize();
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible && this.on) this.loop(); }).observe(canvas);
  }
  resize() {
    const d = Math.min(devicePixelRatio, 1.5); this.d = d;
    this.w = this.c.clientWidth; this.h = this.c.clientHeight;
    this.c.width = this.w * d; this.c.height = this.h * d;
    const n = 0; // no rain: the sky keeps only its lightning
    this.drops = Array.from({ length: n }, () => this.drop(true));
  }
  drop(any) {
    const z = Math.random();
    return { x: Math.random() * this.w * 1.2, y: any ? Math.random() * this.h : -40, l: 14 + z * 36, v: 900 + z * 900, a: 0.08 + z * 0.22, w: 0.6 + z * 0.9 };
  }
  start() { if (this.on) return; this.on = true; this.last = performance.now(); this.loop(); }
  strike() {
    // a bolt in the sky over the skyline + a flash on the clouds
    const x0 = this.w * (0.15 + Math.random() * 0.7), pts = [[x0, -10]];
    let x = x0, y = -10; const yEnd = this.h * (0.28 + Math.random() * 0.2);
    while (y < yEnd) { x += (Math.random() - 0.5) * 46; y += 18 + Math.random() * 26; pts.push([x, y]); }
    this.bolts.push({ pts, life: 1 });
    if (window.gsap) {
      this.flash.style.setProperty("--fx", `${(x0 / this.w) * 100}%`);
      gsap.timeline().to(this.flash, { opacity: 1, duration: 0.05 }).to(this.flash, { opacity: 0.2, duration: 0.08 }).to(this.flash, { opacity: 0.8, duration: 0.05 }).to(this.flash, { opacity: 0, duration: 0.7, ease: "power2.out" });
      gsap.timeline().to(this.back, { filter: "brightness(1.6) saturate(1.1)", duration: 0.06 }).to(this.back, { filter: "brightness(1) saturate(1.05)", duration: 0.9, ease: "power2.out" });
    }
  }
  loop() {
    if (!this.on || !this.visible || this._raf) return;
    const tick = (now) => {
      this._raf = 0;
      if (!this.on || !this.visible) return;
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      const g = this.g, d = this.d;
      if (!this.drops.length && !this.bolts.length && !this._dirty) { this.next -= dt * 1000; if (this.next <= 0) { this.strike(); this.next = 2600 + Math.random() * 5200; } this._raf = requestAnimationFrame(tick); return; }
      this._dirty = this.bolts.length > 0;
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.w, this.h);
      g.lineCap = "round";
      for (const p of this.drops) {
        p.y += p.v * dt; p.x -= p.v * dt * 0.12;
        if (p.y > this.h + 40) Object.assign(p, this.drop(false));
        g.strokeStyle = `rgba(210,220,255,${p.a})`; g.lineWidth = p.w;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + p.l * 0.12, p.y - p.l); g.stroke();
      }
      this.next -= dt * 1000;
      if (this.next <= 0) { this.strike(); this.next = 2600 + Math.random() * 5200; }
      g.globalCompositeOperation = "lighter";
      this.bolts = this.bolts.filter((b) => b.life > 0);
      for (const b of this.bolts) {
        b.life -= dt * 3.2; const a = Math.max(0, b.life) * (Math.random() > 0.25 ? 1 : 0.2);
        g.beginPath(); b.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.shadowColor = "rgba(200,170,255,1)"; g.shadowBlur = 24;
        g.strokeStyle = `rgba(200,170,255,${0.6 * a})`; g.lineWidth = 6; g.stroke();
        g.shadowBlur = 0; g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 1.6; g.stroke();
      }
      g.globalCompositeOperation = "source-over";
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }
}

export async function initHero({ onEnter }) {
  const hero = $("#hero");
  let skip = false, tlRef = null;
  $("#heroSkip").addEventListener("click", () => { skip = true; tlRef?.progress(1); });
  const back = $("#hlBack"), mid = $("#hlMid"), front = $("#hlFront"), over = $("#hlOverhead");
  const doors = $("#heroDoors");
  const [, , frontOk] = await Promise.all([
    loadLayer(back, ["assets/hero/back.webp", "assets/hero/back-placeholder.webp"]),
    loadLayer(mid, ["assets/hero/mid.webp", "assets/hero/mid.png", "assets/hero/mid-placeholder.webp"]),
    loadLayer(front, ["assets/hero/front.webp", "assets/hero/front.png"]),
    loadLayer(over, ["assets/hero/overhead.webp", "assets/hero/overhead-placeholder.webp"]),
  ]);
  if (frontOk) {
    front.hidden = false; $("#hlFrontWrap").classList.add("has-image");
    // name tags under the two figures in the generated front layer
    $("[data-name-a]").style.left = "43.7%"; $("[data-name-b]").style.left = "58.2%";
  }
  // generated door art, if present, replaces the CSS doors' surface
  const doorImg = new Image();
  doorImg.onload = () => doors.querySelectorAll(".door").forEach((d, i) => {
    d.style.background = `url(assets/hero/doors.webp) ${i ? "100%" : "0%"} 50% / 200% 100% no-repeat`;
    d.querySelectorAll(".door__stripe,.door__label").forEach((x) => (x.style.display = "none"));
  });
  doorImg.src = "assets/hero/doors.webp";

  const rain = new Rain($("#rainCanvas"), $("#skyFlash"), back);

  // live stats from the C++ state (peak = Max-Heap root)
  const set = (k, v) => document.querySelectorAll(`[data-hero-stat="${k}"]`).forEach((el) => (el.textContent = v));
  store.subscribe((st) => {
    const s = summary(st);
    set("load", Math.round(s.load).toLocaleString()); set("util", round(s.util, 1)); set("cap", s.cap);
    set("peak", `${s.peak.name} · ${round(util(s.peak), 0)}%`);
  });

  // pointer parallax: each layer drifts a different distance
  const layers = [[".hl--back", 10], [".hl--word", 16], [".hl--mid", 24], [".hl--front", 42]];
  let px = 0, py = 0, sx = 0, sy = 0;
  addEventListener("pointermove", (e) => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; }, { passive: true });
  const gsap = window.gsap;
  const drift = () => {
    sx += (px - sx) * 0.06; sy += (py - sy) * 0.06;
    layers.forEach(([sel, amt]) => { const el = document.querySelector(sel); el.style.translate = `${-sx * amt}px ${-sy * amt * 0.5}px`; });
  };

  const live = () => {
    hero.classList.add("is-live");
    document.body.classList.remove("is-booting");
    rain.start();
    if (gsap && !REDUCED) {
      gsap.ticker.add(drift);
      // the sky breathes: slow drift of the back layer
      gsap.to(".hl--back img", { scale: 1.06, xPercent: -1.5, duration: 18, ease: "sine.inOut", yoyo: true, repeat: -1 });
    }
  };

  if (!gsap || REDUCED) {
    doors.style.display = "none"; $("#hlOverheadWrap").style.display = "none";
    live();
  } else {
    const chars = [...document.querySelectorAll(".hero__word .em-ch")];
    gsap.set(".hl--back", { yPercent: 10, scale: 1.12 });
    gsap.set(".hl--mid", { yPercent: 26, scale: 1.18 });
    gsap.set(".hl--front", { yPercent: 40 });
    gsap.set(chars, { yPercent: 115, opacity: 0 });
    gsap.set([".hero__kicker", "[data-hero=copy]", "[data-hero=stats]"], { opacity: 0 });
    gsap.set("#hlOverhead", { scale: 1.3 });
    const tl = gsap.timeline({ delay: 0.25, onComplete: live });
    tl
      // 1 · doors: the seam lights, a crack of power, then they part
      .to(".door__seam", { opacity: 1, duration: 0.35, ease: "power2.out" }, 0)
      .add(() => sound.zap(), 0.35)
      .to(".door--l", { xPercent: -102, duration: 1.15, ease: EIO }, 0.55)
      .to(".door--r", { xPercent: 102, duration: 1.15, ease: EIO }, 0.55)
      .to(".door__seam", { opacity: 0, duration: 0.3 }, 0.6)
      // 2 · overhead view settles, then tilts up and away to reveal the skyline
      .to("#hlOverhead", { scale: 1.05, duration: 1.6, ease: "power2.out" }, 0.55)
      .to("#hlOverhead", { rotateX: 68, yPercent: -55, opacity: 0, duration: 1.7, ease: "power3.in" }, 2.0)
      .to(".hl--back", { yPercent: 0, scale: 1, duration: 2.2, ease: E }, 2.4)
      .to(".hl--mid", { yPercent: 0, scale: 1, duration: 2.3, ease: E }, 2.55)
      .add(() => rain.start(), 2.6)
      // 3 · the word rises letter by letter (lead), kicker just ahead of it
      .to(".hero__kicker", { opacity: 1, duration: 0.8, ease: "power2.out" }, 3.6)
      .to(chars, { yPercent: 0, opacity: 1, duration: 1.1, ease: E, stagger: { each: 0.07, ease: "power1.in" } }, 3.75)
      .add(() => rain.strike(), 4.5)
      // 4 · the two figures rise into frame at the railing
      .to(".hl--front", { yPercent: 0, duration: 1.6, ease: E }, 5.1)
      // 5 · interface arrives
      .add(() => document.body.classList.remove("is-booting"), 6.2)
      .to("[data-hero=copy]", { opacity: 1, duration: 0.9, ease: "power2.out" }, 6.3)
      .to("[data-hero=stats]", { opacity: 1, duration: 0.9, ease: "power2.out" }, 6.45)
      .set(doors, { display: "none" }, 2.0)
      .set("#hlOverheadWrap", { display: "none" }, 3.8);
    tlRef = tl; if (skip) tl.progress(1);
  }

  $("#enterBtn").addEventListener("click", () => { sound.activate(); rain.strike(); onEnter(); });
}
