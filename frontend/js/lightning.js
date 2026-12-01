// =====================================================================
// lightning.js — the EnergyMind wordmark is struck by lightning nonstop.
// Every element with [data-lightning] gets a 2D canvas overlay; bolts are
// grown with midpoint displacement, branch, flicker for ~250 ms and flash
// the letter they hit. One shared rAF loop; instances that are off-screen
// sleep. prefers-reduced-motion: a steady glow, no strikes.
// =====================================================================
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const instances = new Set();
let raf = 0;

const PRESETS = {
  hero: { pad: 120, every: [320, 950], width: 2.2, branches: 2, reach: 1 },
  nav: { pad: 26, every: [900, 2200], width: 1.2, branches: 1, reach: 0.6 },
  footer: { pad: 70, every: [500, 1400], width: 1.8, branches: 2, reach: 0.9 },
};

function jag(ax, ay, bx, by, spread, depth = 6) {
  let pts = [[ax, ay], [bx, by]];
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    const amp = spread / (d + 1) ** 1.35;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      const nx = -(y2 - y1), ny = x2 - x1, len = Math.hypot(nx, ny) || 1;
      const o = (Math.random() - 0.5) * amp;
      next.push([(x1 + x2) / 2 + (nx / len) * o, (y1 + y2) / 2 + (ny / len) * o], pts[i + 1]);
    }
    pts = next;
  }
  return pts;
}

class Lightning {
  constructor(el) {
    this.el = el;
    this.cfg = PRESETS[el.dataset.lightning] || PRESETS.nav;
    const text = el.textContent;
    el.setAttribute("aria-label", text.trim());
    // split into letters, keeping inner <b> styling
    const walk = (node) => [...node.childNodes].map((n) => {
      if (n.nodeType === 3) return [...n.textContent].map((c) => `<span class="em-ch" aria-hidden="true">${c}</span>`).join("");
      const tag = n.tagName.toLowerCase();
      return `<${tag} aria-hidden="true">${walk(n)}</${tag}>`;
    }).join("");
    el.innerHTML = walk(el);
    this.chars = [...el.querySelectorAll(".em-ch")].filter((c) => c.textContent.trim());
    this.canvas = document.createElement("canvas");
    this.canvas.className = "em-bolts";
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.left = this.canvas.style.top = `-${this.cfg.pad}px`;
    el.appendChild(this.canvas);
    this.g = this.canvas.getContext("2d");
    this.bolts = [];
    this.visible = false;
    this.next = performance.now() + 400;
    new ResizeObserver(() => this.resize()).observe(el);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) wake(); }).observe(el);
    this.resize();
  }
  resize() {
    const d = Math.min(devicePixelRatio, 2);
    const w = this.el.offsetWidth + this.cfg.pad * 2, h = this.el.offsetHeight + this.cfg.pad * 2;
    this.d = d; this.w = w; this.h = h;
    this.canvas.width = Math.max(1, w * d); this.canvas.height = Math.max(1, h * d);
    this.canvas.style.width = w + "px"; this.canvas.style.height = h + "px";
  }
  strike() {
    if (!this.chars.length) return;
    const ch = this.chars[(Math.random() * this.chars.length) | 0];
    const er = this.el.getBoundingClientRect(), cr = ch.getBoundingClientRect();
    const p = this.cfg.pad;
    const tx = cr.left - er.left + p + cr.width * (0.3 + Math.random() * 0.4);
    const ty = cr.top - er.top + p + cr.height * (0.25 + Math.random() * 0.3);
    const fromTop = Math.random() < 0.7;
    const sx = fromTop ? tx + (Math.random() - 0.5) * p * 1.6 * this.cfg.reach : (Math.random() < 0.5 ? 0 : this.w);
    const sy = fromTop ? Math.random() * p * 0.35 : ty + (Math.random() - 0.5) * p;
    const main = jag(sx, sy, tx, ty, Math.hypot(tx - sx, ty - sy) * 0.32);
    const paths = [main];
    for (let b = 0; b < this.cfg.branches; b++) {
      const at = main[(main.length * (0.25 + Math.random() * 0.5)) | 0];
      const ang = Math.atan2(ty - sy, tx - sx) + (Math.random() - 0.5) * 1.6;
      const len = 20 + Math.random() * p * 0.6;
      paths.push(jag(at[0], at[1], at[0] + Math.cos(ang) * len, at[1] + Math.sin(ang) * len, len * 0.4, 4));
    }
    const hue = Math.random() < 0.65 ? "190,140,255" : Math.random() < 0.5 ? "120,230,255" : "255,226,120";
    this.bolts.push({ paths, life: 1, hue, flick: 0 });
    ch.classList.remove("is-struck"); void ch.offsetWidth; ch.classList.add("is-struck");
    setTimeout(() => ch.classList.remove("is-struck"), 260);
  }
  frame(now) {
    if (!this.visible) return false;
    if (now > this.next) {
      this.strike();
      if (Math.random() < 0.25) this.strike(); // occasional double strike
      const [a, b] = this.cfg.every; this.next = now + a + Math.random() * (b - a);
    }
    const g = this.g, d = this.d;
    if (!this.bolts.length && !this._dirty) return true; // nothing to draw this frame
    this._dirty = this.bolts.length > 0;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.globalCompositeOperation = "lighter";
    g.lineCap = g.lineJoin = "round";
    this.bolts = this.bolts.filter((b) => b.life > 0);
    for (const b of this.bolts) {
      b.life -= 0.075;
      const on = Math.random() > 0.22 ? 1 : 0.25; // flicker
      const a = Math.max(0, b.life) * on;
      b.paths.forEach((pts, i) => {
        const w = this.cfg.width * (i ? 0.55 : 1);
        g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.shadowColor = `rgba(${b.hue},1)`; g.shadowBlur = 10;
        g.strokeStyle = `rgba(${b.hue},${0.55 * a})`; g.lineWidth = w * 3.2; g.stroke();
        g.shadowBlur = 0;
        g.strokeStyle = `rgba(255,255,255,${0.95 * a})`; g.lineWidth = w; g.stroke();
      });
    }
    return true;
  }
}

function loop(now) {
  let any = false;
  instances.forEach((i) => (any = i.frame(now) || any));
  raf = any ? requestAnimationFrame(loop) : 0;
}
function wake() { if (!raf && !REDUCED) raf = requestAnimationFrame(loop); }

export function initLightning(root = document) {
  root.querySelectorAll("[data-lightning]").forEach((el) => { if (!el.__lightning) { el.__lightning = new Lightning(el); instances.add(el.__lightning); } });
  wake();
}
