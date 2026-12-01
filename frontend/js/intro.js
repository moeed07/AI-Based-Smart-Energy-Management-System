// =====================================================================
// intro.js — cinematic opening.
// A neon sci-fi corridor of metal frames recedes to a hexagonal podium
// with a framed title panel. Corridor lights wake from far to near,
// lightning arcs from the walls into the panel, and ENERGYMIND
// materialises inside it. ENTER flies the camera through the panel.
// =====================================================================
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { LOW_POWER } from "./scenes.js";
import { sound } from "./sound.js";

const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const PURPLE = 0xa855f7, VIOLET = 0x7928ca, CYAN = 0x00f0ff, BLUE = 0x00c8ff, YELLOW = 0xffd600;
const R = 12.5;                       // corridor radius
const FLOOR_Y = -R * Math.cos(Math.PI / 8); // octagon floor
const PANEL_Z = -36, W = 22, H = 9.6;
const POD_TOP = FLOOR_Y + 3.4;
const PANEL_Y = POD_TOP + 0.8 + H / 2; // panel sits just above the podium
const FRAMES = LOW_POWER ? 7 : 10, GAP = 5;

function octagonFrame(radius, thick, depth, mat) {
  const g = new THREE.Group();
  const side = 2 * radius * Math.tan(Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(side + thick * 0.8, thick, depth), mat);
    seg.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    seg.rotation.z = a + Math.PI / 2;
    g.add(seg);
  }
  return g;
}

function bolt(from, to, spread = 1.1) {
  // midpoint displacement: jagged path between two points
  let pts = [from.clone(), to.clone()];
  for (let lvl = 0; lvl < 5; lvl++) {
    const next = [pts[0]];
    const amp = spread / (lvl + 1) ** 1.25;
    for (let i = 0; i < pts.length - 1; i++) {
      const m = pts[i].clone().lerp(pts[i + 1], 0.5);
      m.x += (Math.random() - 0.5) * amp; m.y += (Math.random() - 0.5) * amp; m.z += (Math.random() - 0.5) * amp * 0.6;
      next.push(m, pts[i + 1]);
    }
    pts = next;
  }
  return pts;
}

class Corridor {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }));
    r.setPixelRatio(Math.min(devicePixelRatio, LOW_POWER ? 1 : 1.5));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.9;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x02060f);
    s.fog = new THREE.Fog(0x02060f, 18, 62);
    const pm = new THREE.PMREMGenerator(r);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.25;

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 140);
    this.camBase = new THREE.Vector3(0, PANEL_Y + 0.6, PANEL_Z + 23);
    this.camera.position.copy(this.camBase);
    this.look = new THREE.Vector3(0, PANEL_Y, PANEL_Z);

    const metal = new THREE.MeshStandardMaterial({ color: 0x1b2438, metalness: 0.92, roughness: 0.35 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x0a0f1b, metalness: 0.85, roughness: 0.5 });

    // ---- corridor: heavy metal frames, thin neon rings, wall plates with slit lights
    this.strips = [];
    for (let i = 0; i < FRAMES; i++) {
      const zz = PANEL_Z + 3 + i * GAP;
      const frame = octagonFrame(R, 0.9, 0.9, metal); frame.position.z = zz; s.add(frame);
      const color = i % 3 === 1 ? BLUE : i % 3 === 2 ? CYAN : PURPLE;
      const m = new THREE.MeshStandardMaterial({ color: 0, emissive: color, emissiveIntensity: 0 });
      const ring = octagonFrame(R - 0.55, 0.07, 0.07, m); ring.position.z = zz + 0.5; s.add(ring);
      for (let k = 0; k < 8; k++) {
        if (k === 6) continue; // floor stays open for the runway
        const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
        const side = 2 * (R + 0.4) * Math.tan(Math.PI / 8);
        const p = new THREE.Mesh(new THREE.BoxGeometry(side, 0.15, GAP - 0.9), darkMetal);
        p.position.set(Math.cos(a) * (R + 0.4), Math.sin(a) * (R + 0.4), zz + GAP / 2); p.rotation.z = a + Math.PI / 2; s.add(p);
        if ((k + i) % 2 === 0) {
          const slit = new THREE.Mesh(new THREE.BoxGeometry(side * 0.55, 0.04, 0.04), m);
          slit.position.set(Math.cos(a) * (R + 0.3), Math.sin(a) * (R + 0.3), zz + GAP / 2); slit.rotation.z = a + Math.PI / 2; s.add(slit);
        }
      }
      this.strips.push({ m, z: zz, base: 0.9 + (i % 3) * 0.2 });
    }
    this.strips.sort((a, b) => b.z - a.z); // nearest first

    // ---- floor: dark mirror + glowing centre runway
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 120), new THREE.MeshStandardMaterial({ color: 0x040914, metalness: 0.9, roughness: 0.25 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, FLOOR_Y, -10); s.add(floor);
    this.runway = [];
    for (let i = 0; i < 26; i++) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 1.4), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0 }));
      d.position.set(0, FLOOR_Y + 0.02, PANEL_Z + 8 + i * 1.8); s.add(d); this.runway.push(d);
    }
    [-3.4, 3.4].forEach((x) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 90), new THREE.MeshBasicMaterial({ color: VIOLET })); l.position.set(x, FLOOR_Y + 0.02, -10); s.add(l); });

    // ---- hexagonal podium (three tiers, neon edges)
    const pod = new THREE.Group(); pod.position.set(0, FLOOR_Y, PANEL_Z + 2.5); s.add(pod);
    [[9.5, 1.2], [8, 1.1], [6.4, 1.1]].forEach(([rad, h], i) => {
      const y = [0, 1.2, 2.3][i] + h / 2;
      const tier = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad + 0.3, h, 6), i === 1 ? darkMetal : metal); tier.position.y = y; pod.add(tier);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(rad + 0.02, rad + 0.32, h, 6)), new THREE.LineBasicMaterial({ color: i === 2 ? YELLOW : i ? CYAN : PURPLE }));
      edge.position.y = y; pod.add(edge);
    });
    this.podGlow = new THREE.Mesh(new THREE.CircleGeometry(5.4, 6), new THREE.MeshBasicMaterial({ color: PURPLE, transparent: true, opacity: 0 }));
    this.podGlow.rotation.x = -Math.PI / 2; this.podGlow.position.y = 3.42; pod.add(this.podGlow);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 3.2, 1.2, 6, 1, true), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.beam.position.y = 4.0; pod.add(this.beam);

    // ---- framed title panel (the HTML title sits inside it)
    const panel = (this.panel = new THREE.Group()); panel.position.set(0, PANEL_Y, PANEL_Z); s.add(panel);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ color: 0x02050d, metalness: 0.5, roughness: 0.2 }));
    panel.add(glass);
    [[0, H / 2 + 0.35, W + 1.4, 0.7], [0, -H / 2 - 0.35, W + 1.4, 0.7], [-W / 2 - 0.35, 0, 0.7, H], [W / 2 + 0.35, 0, 0.7, H]].forEach(([x, y, w, h]) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.8), metal); b.position.set(x, y, 0); panel.add(b);
    });
    this.panelEdge = new THREE.MeshStandardMaterial({ color: 0, emissive: PURPLE, emissiveIntensity: 0 });
    [[0, H / 2 + 0.02, W, 0.06], [0, -H / 2 - 0.02, W, 0.06], [-W / 2 - 0.02, 0, 0.06, H], [W / 2 + 0.02, 0, 0.06, H]].forEach(([x, y, w, h]) => {
      const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.85), this.panelEdge); e.position.set(x, y, 0.02); panel.add(e);
    });
    this.corners = [];
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sy]) => {
      const m = new THREE.MeshBasicMaterial({ color: YELLOW, transparent: true, opacity: 0 });
      const a = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.1), m); a.position.set(sx * (W / 2 + 0.75) - sx * 0.9, sy * (H / 2 + 0.85), 0.5);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.8, 0.1), m); b.position.set(sx * (W / 2 + 0.85), sy * (H / 2 + 0.75) - sy * 0.9, 0.5);
      panel.add(a, b); this.corners.push(m);
    });
    const scan = document.createElement("canvas"); scan.width = 4; scan.height = 256;
    const sg = scan.getContext("2d"); for (let y = 0; y < 256; y += 4) { sg.fillStyle = `rgba(0,240,255,${y % 32 === 0 ? 0.1 : 0.03})`; sg.fillRect(0, y, 4, 1); }
    const scanTex = new THREE.CanvasTexture(scan); scanTex.wrapT = THREE.RepeatWrapping; scanTex.repeat.set(1, 3);
    this.scanMat = new THREE.MeshBasicMaterial({ map: scanTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const scanPlane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), this.scanMat); scanPlane.position.z = 0.03; panel.add(scanPlane);
    this.panelW = W; this.panelH = H;

    // ---- lightning: a pool of bolt lines reused
    this.bolts = [];
    for (let i = 0; i < 5; i++) {
      const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(33 * 3), 3));
      const core = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      const glowGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(33 * 3), 3));
      const glow = new THREE.Line(glowGeo, new THREE.LineBasicMaterial({ color: i % 2 ? CYAN : PURPLE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.add(core, glow);
      this.bolts.push({ core, glow, life: 0 });
    }
    this.flash = new THREE.PointLight(0xb98cff, 0, 30, 1.5); s.add(this.flash);
    this.boltRate = 0;

    // ---- dust motes drifting toward the camera
    const n = LOW_POWER ? 500 : 1400, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 2 * R; pos[i * 3 + 1] = (Math.random() - 0.5) * 2 * R; pos[i * 3 + 2] = PANEL_Z + Math.random() * 40; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x9fd8ff, size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.add(this.dust);

    s.add(new THREE.HemisphereLight(0x6f5cff, 0x050510, 0.35));
    const back = new THREE.PointLight(PURPLE, 90, 40, 1.6); back.position.set(0, PANEL_Y + 4, PANEL_Z + 8); s.add(back);
    const fill = new THREE.PointLight(BLUE, 50, 35, 1.6); fill.position.set(0, 0, PANEL_Z + 22); s.add(fill);

    if (!LOW_POWER) {
      this.composer = new EffectComposer(r);
      this.composer.addPass(new RenderPass(s, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.45, 0.42));
      this.composer.addPass(new OutputPass());
    }

    this.fly = 0; this.mouse = new THREE.Vector2();
    addEventListener("pointermove", (e) => this.mouse.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1), { passive: true });
    this.clock = new THREE.Clock();
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => (e.isIntersecting ? this.start() : this.stop())).observe(canvas);
    this.resize();
  }

  /** A strike from a random wall point into the panel frame. */
  strike() {
    const b = this.bolts.find((x) => x.life <= 0); if (!b) return;
    const a = Math.random() * Math.PI * 2;
    const zFrom = PANEL_Z + 4 + Math.random() * 14;
    const from = new THREE.Vector3(Math.cos(a) * (R - 0.8), Math.sin(a) * (R - 0.8), zFrom);
    const edge = Math.random();
    const W = this.panelW / 2, H = this.panelH / 2;
    const to = new THREE.Vector3(edge < 0.5 ? (Math.random() * 2 - 1) * W : Math.sign(Math.cos(a) || 1) * W, edge < 0.5 ? Math.sign(Math.sin(a) || 1) * H : (Math.random() * 2 - 1) * H, 0.4).add(this.panel.position);
    const pts = bolt(from, to, 2.2);
    const arr = b.core.geometry.attributes.position.array, garr = b.glow.geometry.attributes.position.array;
    pts.forEach((p, i) => { arr.set([p.x, p.y, p.z], i * 3); garr.set([p.x + 0.03, p.y + 0.03, p.z], i * 3); });
    b.core.geometry.attributes.position.needsUpdate = b.glow.geometry.attributes.position.needsUpdate = true;
    b.life = 1;
    this.flash.position.copy(to); this.flash.intensity = 80;
    this.panelEdge.emissiveIntensity = Math.max(this.panelEdge.emissiveIntensity, 3);
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w) return;
    this.renderer.setSize(w, h, false); this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    // keep the panel framed on portrait screens
    this.camera.fov = w / h < 1 ? 95 : 55;
    this.camera.updateProjectionMatrix();
  }
  start() { if (this.running) return; this.running = true; this.clock.getDelta(); this.loop(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  loop() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(() => this.loop());
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime;
    if (!REDUCED) {
      if (Math.random() < this.boltRate * dt) this.strike();
      const p = this.dust.geometry.attributes.position.array;
      for (let i = 2; i < p.length; i += 3) { p[i] += dt * 1.2; if (p[i] > PANEL_Z + 40) p[i] = PANEL_Z; }
      this.dust.geometry.attributes.position.needsUpdate = true;
      this.scanMat.map.offset.y = -t * 0.05;
    }
    this.bolts.forEach((b) => {
      if (b.life <= 0) return;
      b.life -= dt * 4;
      const o = Math.max(0, b.life) * (Math.random() > 0.25 ? 1 : 0.15);
      b.core.material.opacity = o; b.glow.material.opacity = o * 0.8;
    });
    this.flash.intensity *= 0.86;
    this.panelEdge.emissiveIntensity += ((this.panelBase ?? 0) - this.panelEdge.emissiveIntensity) * 0.08;
    // camera: slow push-in with a breathing sway and pointer parallax, plus the ENTER fly-through
    const push = REDUCED ? 0 : Math.sin(t * 0.25) * 0.6;
    const flyZ = this.fly * (this.camBase.z - PANEL_Z + 2);
    this.camera.position.set(this.camBase.x + this.mouse.x * 0.9, this.camBase.y - this.mouse.y * 0.5 + Math.sin(t * 0.5) * 0.08, this.camBase.z - push - flyZ);
    this.camera.lookAt(this.look.x + this.mouse.x * 0.4, this.look.y, this.look.z);
    this.composer ? this.composer.render() : this.renderer.render(this.scene, this.camera);
  }
}

// Small 2D spark emitter for yellow sparks around the HTML title
class Sparks {
  constructor(canvas, anchor) {
    this.c = canvas; this.g = canvas.getContext("2d"); this.anchor = anchor; this.p = []; this.active = false;
    addEventListener("resize", () => this.resize()); this.resize();
  }
  resize() { const d = Math.min(devicePixelRatio, 2); this.d = d; this.c.width = this.c.clientWidth * d; this.c.height = this.c.clientHeight * d; }
  burst(n = 40) {
    if (REDUCED) return;
    const r = this.anchor.getBoundingClientRect(), cr = this.c.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const onX = Math.random() < 0.5;
      const x = r.left - cr.left + (onX ? Math.random() * r.width : Math.random() < 0.5 ? 0 : r.width);
      const y = r.top - cr.top + (onX ? (Math.random() < 0.5 ? 0 : r.height) : Math.random() * r.height);
      const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 5;
      this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 1, w: 1 + Math.random() * 1.5 });
    }
    if (!this.active) { this.active = true; this.tick(); } // the loop only runs while sparks exist
  }
  tick() {
    const g = this.g, d = this.d;
    g.clearRect(0, 0, this.c.width, this.c.height);
    if (!this.p.length) { this.active = false; return; }
    requestAnimationFrame(() => this.tick());
    g.globalCompositeOperation = "lighter";
    this.p = this.p.filter((s) => s.life > 0);
    for (const s of this.p) {
      const px = s.x, py = s.y;
      s.x += s.vx; s.y += s.vy; s.vy += 0.12; s.life -= 0.024;
      g.strokeStyle = `rgba(255, ${200 + (s.life * 55) | 0}, ${(s.life * 120) | 0}, ${s.life})`;
      g.lineWidth = s.w * d;
      g.beginPath(); g.moveTo(px * d, py * d); g.lineTo(s.x * d, s.y * d); g.stroke();
    }
  }
}

export function initIntro({ onEnter }) {
  const canvas = document.getElementById("introCanvas");
  const title = document.getElementById("introTitle");
  const word = title.querySelector(".intro__word");
  word.innerHTML = [...word.textContent].map((ch) => `<span class="ch">${ch}</span>`).join("");
  const chars = [...word.querySelectorAll(".ch")];
  const scene = new Corridor(canvas);
  const sparks = new Sparks(document.getElementById("sparkCanvas"), title);
  const clock = document.getElementById("introClock");
  setInterval(() => (clock.textContent = new Date().toLocaleTimeString([], { hour12: false })), 1000);

  const gsap = window.gsap;
  const S = scene;
  const show = () => {
    S.strips.forEach((st) => (st.m.emissiveIntensity = st.base)); S.runway.forEach((d) => (d.material.opacity = 0.8));
    S.dust.material.opacity = 0.6; S.panelBase = 1.6; S.corners.forEach((m) => (m.opacity = 1)); S.scanMat.opacity = 1; S.beam.material.opacity = 0.25; S.podGlow.material.opacity = 0.25;
    document.querySelectorAll(".intro__word .ch,[data-intro-kicker],[data-intro-sub],[data-intro-tag],[data-intro-btn]").forEach((el) => (el.style.opacity = 1));
  };
  if (!gsap || REDUCED) show();
  else {
    // Lead: the title. Support: subtitle → tagline → button (overlapping, shrinking gaps).
    // Decoration: corridor lights wake far → near as one wave before the title arrives.
    const far = [...S.strips].reverse();
    const tl = gsap.timeline({ delay: 0.25 });
    tl.to(S.dust.material, { opacity: 0.6, duration: 2.5 }, 0)
      .add(() => sound.activate(), 0.3);
    far.forEach((st, i) => {
      const at = 0.3 + Math.pow(i / far.length, 0.8) * 1.6; // decelerating wave toward the viewer
      tl.to(st.m, { emissiveIntensity: st.base * 2.2, duration: 0.08, ease: "none" }, at)
        .to(st.m, { emissiveIntensity: 0.2, duration: 0.06 }, at + 0.08)
        .to(st.m, { emissiveIntensity: st.base, duration: 0.4, ease: "power2.out" }, at + 0.14);
    });
    tl.to(S.runway.map((d) => d.material), { opacity: 0.85, duration: 0.3, stagger: { each: 0.04, from: "end" } }, 0.4)
      .to(S.podGlow.material, { opacity: 0.25, duration: 1 }, 1.6)
      .to(S.beam.material, { opacity: 0.25, duration: 0.8 }, 1.9)
      .add(() => { S.boltRate = 3.5; S.strike(); S.strike(); }, 2.0)
      .to(S, { panelBase: 1.6, duration: 0.6 }, 2.1)
      .to(S.scanMat, { opacity: 1, duration: 0.8 }, 2.1)
      .to(S.corners, { opacity: 1, duration: 0.25, stagger: 0.06 }, 2.2)
      .add(() => sparks.burst(40), 2.3)
      .fromTo(chars, { opacity: 0, y: 26, filter: "blur(10px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.9, ease: "power3.out", stagger: { each: 0.06, ease: "power1.in" }, clearProps: "filter" }, 2.35)
      .add(() => { sparks.burst(80); sound.zap(); for (let i = 0; i < 4; i++) setTimeout(() => S.strike(), i * 70); }, 3.05)
      .fromTo("#boltPath", { strokeDashoffset: 1400, opacity: 1 }, { strokeDashoffset: 0, duration: 0.45, ease: "power2.in" }, 3.05)
      .add(() => chars.forEach((c, i) => setTimeout(() => { c.classList.remove("is-zap"); void c.offsetWidth; c.classList.add("is-zap"); }, i * 40)), 3.1)
      .to("#boltPath", { opacity: 0, duration: 0.35 }, 3.55)
      .to("[data-intro-kicker]", { opacity: 1, duration: 0.5 }, 3.3)
      .fromTo("[data-intro-sub]", { opacity: 0, letterSpacing: "0.75em" }, { opacity: 1, letterSpacing: "0.42em", duration: 1.1, ease: "power3.out" }, 3.35)
      .fromTo("[data-intro-tag]", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.7, ease: "power2.out" }, 3.6)
      .fromTo("[data-intro-btn]", { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.7, ease: "back.out(1.5)" }, 3.75)
      .add(() => (S.boltRate = 0.55), 4.1);
    // occasional sparks while idle (only while the intro is on screen)
    setInterval(() => S.running && Math.random() < 0.45 && sparks.burst(12), 3000);
  }

  document.getElementById("enterBtn").addEventListener("click", () => {
    sound.activate();
    if (!gsap || REDUCED) return onEnter();
    sparks.burst(90);
    for (let i = 0; i < 5; i++) setTimeout(() => S.strike(), i * 60);
    gsap.timeline()
      .to(".intro__content", { scale: 1.12, opacity: 0, duration: 0.7, ease: "power2.in" }, 0)
      .to(S, { fly: 1, duration: 1.5, ease: "power3.inOut" }, 0)
      .add(onEnter, 1.0)
      .set(".intro__content", { clearProps: "transform,opacity" }, 2.6)
      .set(S, { fly: 0 }, 2.6);
  });
}
