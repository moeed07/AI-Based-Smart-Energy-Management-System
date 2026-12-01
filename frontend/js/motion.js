// =====================================================================
// motion.js — everything answers the pointer.
//  • a soft light follows the cursor across the page
//  • cards tilt in 3D toward the pointer with a moving glare
//  • buttons are magnetic (lean toward the pointer, spring back)
//  • stat cards float gently while idle
// One shared rAF loop with lerped values (no layout reads per frame),
// transform-only. Touch devices and reduced motion get none of it.
// =====================================================================
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;

const TILT = ".member, .op-card, .stat, .intel__core, .intel__peak, .hstat, .holo, .leader, .intel__bars";
const MAGNET = ".btn, .chip, .icon-btn";

export function initMotion() {
  if (REDUCED || !FINE) return;
  // cursor light
  const glow = document.createElement("div"); glow.className = "cursor-glow"; document.body.appendChild(glow);
  let mx = innerWidth / 2, my = innerHeight / 2, gx = mx, gy = my;
  addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });

  const tilts = new Map(); // el -> {rx, ry, tx, ty, active}
  const magnets = new Map();
  const bindTilt = (el) => {
    if (tilts.has(el)) return;
    el.setAttribute("data-tilt", "");
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    const st = { rx: 0, ry: 0, tx: 0, ty: 0 };
    tilts.set(el, st);
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      const strength = Math.min(1, 520 / Math.max(r.width, r.height)) * 9; // big panels tilt less
      st.tx = (0.5 - py) * strength; st.ty = (px - 0.5) * strength; st.on = true;
      el.style.setProperty("--gx", `${px * 100}%`); el.style.setProperty("--gy", `${py * 100}%`);
    });
    el.addEventListener("pointerleave", () => { st.tx = 0; st.ty = 0; });
  };
  const bindMagnet = (el) => {
    if (magnets.has(el)) return;
    const st = { x: 0, y: 0, tx: 0, ty: 0 };
    magnets.set(el, st);
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      st.tx = (e.clientX - (r.left + r.width / 2)) * 0.18; st.ty = (e.clientY - (r.top + r.height / 2)) * 0.28; st.on = true;
    });
    el.addEventListener("pointerleave", () => { st.tx = 0; st.ty = 0; });
  };
  const scan = () => {
    document.querySelectorAll(TILT).forEach(bindTilt);
    document.querySelectorAll(MAGNET).forEach(bindMagnet);
    document.querySelectorAll(".stat, .hstat").forEach((el) => el.classList.add("floaty"));
  };
  scan();
  // cards created later (operations dialog, team, leaderboard) get bound too
  let pending = 0;
  new MutationObserver(() => { clearTimeout(pending); pending = setTimeout(scan, 250); }).observe(document.body, { childList: true, subtree: true });

  const tick = () => {
    gx += (mx - gx) * 0.12; gy += (my - gy) * 0.12;
    glow.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
    tilts.forEach((st, el) => {
      st.rx += (st.tx - st.rx) * 0.12; st.ry += (st.ty - st.ry) * 0.12;
      if (!st.on) return;
      if (Math.abs(st.rx) + Math.abs(st.ry) < 0.01 && st.tx === 0 && st.ty === 0) { el.style.transform = ""; st.on = false; return; }
      el.style.transform = `perspective(1000px) rotateX(${st.rx.toFixed(2)}deg) rotateY(${st.ry.toFixed(2)}deg) translateZ(0)`;
    });
    magnets.forEach((st, el) => {
      st.x += (st.tx - st.x) * 0.18; st.y += (st.ty - st.y) * 0.18;
      if (!st.on) return;
      if (Math.abs(st.x) + Math.abs(st.y) < 0.05 && st.tx === 0 && st.ty === 0) { el.style.translate = ""; st.on = false; return; }
      el.style.translate = `${st.x.toFixed(1)}px ${st.y.toFixed(1)}px`;
    });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
