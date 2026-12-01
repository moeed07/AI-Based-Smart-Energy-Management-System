// =====================================================================
// control-room.js — an animated 3D grid-operations control room behind
// the Energy Intelligence Center. Curved consoles with rows of monitors
// face a wraparound video wall; light strips, glossy floor reflections,
// light shafts and drifting dust give it depth. Every screen is a live
// canvas drawn from the C++ state: zone loads, the max-heap peak, the
// weighted graph and a rolling load trace.
// =====================================================================
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { store, summary, themeFor, util, uniqueEdges, round } from "./api.js";
import { LOW_POWER, DPR } from "./scenes.js";

const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FONT = "500 {s}px 'Geist Mono', ui-monospace, monospace";
const font = (s) => FONT.replace("{s}", s);

// ------------------------------------------------------------------ live screen painters
function paintWall(g, W, H, st, t) {
  g.fillStyle = "#05030d"; g.fillRect(0, 0, W, H);
  // faint grid
  g.strokeStyle = "rgba(168,85,247,0.08)"; g.lineWidth = 1;
  for (let x = 0; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y < H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  if (!st) return;
  const s = summary(st);
  // left: zone load bars
  g.fillStyle = "#c9a6ff"; g.font = font(22); g.fillText("ZONE LOAD  ·  HASH TABLE", 40, 54);
  st.zones.forEach((z, i) => {
    const y = 96 + i * 92, u = util(z), w = 520;
    g.fillStyle = "rgba(255,255,255,0.75)"; g.font = font(20); g.fillText(`${z.id}  ${z.name.toUpperCase()}`, 40, y);
    g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(40, y + 14, w, 22);
    g.fillStyle = u >= 80 ? "#ffd600" : themeFor(z.id).accent; g.fillRect(40, y + 14, w * Math.min(u, 100) / 100, 22);
    g.fillStyle = "#fff"; g.font = font(20); g.fillText(`${round(z.currentLoad)} / ${z.maxCapacity} kW · ${round(u, 1)}%`, 40 + w + 20, y + 32);
  });
  // centre: network map
  const cx = W * 0.52, cy = H * 0.52, P = { 101: [-1, -1], 102: [1, -1], 103: [-1, 1], 104: [1, 1] };
  const pt = (id) => [cx + (P[id]?.[0] ?? 0) * 190, cy + (P[id]?.[1] ?? 0) * 120];
  g.fillStyle = "#c9a6ff"; g.font = font(22); g.fillText("WEIGHTED GRAPH", cx - 110, 54);
  uniqueEdges(st).forEach((e, k) => {
    const [x1, y1] = pt(e.a), [x2, y2] = pt(e.b);
    g.strokeStyle = "rgba(0,200,255,0.55)"; g.lineWidth = 2 + e.lineCapacity / 80; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    const f = (t * 0.25 + k * 0.27) % 1;
    g.fillStyle = "#fff"; g.beginPath(); g.arc(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, 5, 0, 7); g.fill();
    g.fillStyle = "rgba(255,255,255,0.6)"; g.font = font(16); g.fillText(`${e.lineCapacity}kW ${e.transmissionLoss}%`, (x1 + x2) / 2 + 8, (y1 + y2) / 2 - 8);
  });
  st.zones.forEach((z) => {
    const [x, y] = pt(z.id), u = util(z);
    g.fillStyle = u >= 80 ? "#ffd600" : themeFor(z.id).accent;
    g.beginPath(); g.arc(x, y, 16 + 4 * Math.sin(t * 3 + z.id), 0, 7); g.fill();
    g.fillStyle = "#fff"; g.font = font(18); g.fillText(String(z.id), x - 18, y + 46);
  });
  // right: KPIs
  const rx = W * 0.74;
  g.fillStyle = "#c9a6ff"; g.font = font(22); g.fillText("GRID STATUS", rx, 54);
  [["TOTAL LOAD", `${Math.round(s.load)} kW`], ["UTILISATION", `${s.util.toFixed(1)} %`], ["PEAK · MAX-HEAP ROOT", s.peak.name.toUpperCase()], ["AVAILABLE", `${Math.round(s.avail)} kW`], ["ENERGY LOGS", String(s.logs)]].forEach(([k, v], i) => {
    const y = 104 + i * 74;
    g.fillStyle = "rgba(255,255,255,0.5)"; g.font = font(16); g.fillText(k, rx, y);
    g.fillStyle = i === 2 ? "#ffe27a" : "#fff"; g.font = font(30); g.fillText(v, rx, y + 34);
  });
  // scan line
  const sy = (t * 90) % H; g.fillStyle = "rgba(201,166,255,0.08)"; g.fillRect(0, sy, W, 3);
}

function paintMonitor(g, W, H, st, t, kind, seed) {
  g.fillStyle = "#04020a"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(201,166,255,0.25)"; g.strokeRect(6, 6, W - 12, H - 12);
  if (!st) return;
  if (kind === 0) { // rolling load trace
    g.strokeStyle = "#a855f7"; g.lineWidth = 3; g.beginPath();
    const s = summary(st);
    for (let x = 0; x <= W; x += 6) { const y = H * 0.6 - (s.util / 100) * H * 0.35 + Math.sin(x * 0.05 + t * 2 + seed) * 14 + Math.sin(x * 0.13 - t * 3) * 6; x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke(); g.fillStyle = "#fff"; g.font = font(22); g.fillText(`${s.util.toFixed(1)}%`, 18, 36);
  } else if (kind === 1) { // zone bars
    st.zones.forEach((z, i) => { const bw = (W - 60) / st.zones.length, hgt = (util(z) / 120) * (H - 60); g.fillStyle = util(z) >= 80 ? "#ffd600" : themeFor(z.id).accent; g.fillRect(30 + i * bw + 6, H - 24 - hgt, bw - 12, hgt); });
  } else { // heap root readout
    const p = summary(st).peak;
    g.fillStyle = "rgba(255,255,255,0.55)"; g.font = font(18); g.fillText("MAX-HEAP ROOT", 18, 34);
    g.fillStyle = "#ffe27a"; g.font = font(26); g.fillText(p.name.toUpperCase().slice(0, 18), 18, 74);
    g.fillStyle = "#fff"; g.font = font(22); g.fillText(`${round(p.currentLoad)} / ${p.maxCapacity} kW`, 18, 110);
    const bar = (Math.sin(t * 4 + seed) * 0.5 + 0.5) * 0.15 + util(p) / 100 * 0.85;
    g.fillStyle = "rgba(255,255,255,0.1)"; g.fillRect(18, 128, W - 36, 12); g.fillStyle = "#ffd600"; g.fillRect(18, 128, (W - 36) * Math.min(1, bar), 12);
  }
}

export class ControlRoom {
  constructor(canvas) {
    if (!canvas) return;
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW_POWER, powerPreference: "high-performance" }));
    r.setPixelRatio(LOW_POWER ? 1 : Math.min(DPR, 1));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = false; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x05030c);
    s.fog = new THREE.FogExp2(0x05030c, 0.03);
    s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.25;
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.clock = new THREE.Clock();
    this.state = null;
    this.screens = [];

    // floor: glossy dark stone
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshPhysicalMaterial({ color: 0x0a0814, roughness: 0.18, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
    // floor light inlays
    for (let i = -3; i <= 3; i++) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 30), new THREE.MeshBasicMaterial({ color: 0x7928ca, transparent: true, opacity: 0.45 }));
      strip.rotation.x = -Math.PI / 2; strip.position.set(i * 4.2, 0.01, 2); s.add(strip);
    }

    // wraparound video wall (inside of a cylinder segment)
    const WR = 15;
    this.wallCanvas = document.createElement("canvas"); this.wallCanvas.width = 2048; this.wallCanvas.height = 560;
    this.wallG = this.wallCanvas.getContext("2d");
    this.wallTex = new THREE.CanvasTexture(this.wallCanvas); this.wallTex.colorSpace = THREE.SRGBColorSpace; this.wallTex.anisotropy = 8;
    this.wallTex.wrapS = THREE.RepeatWrapping; this.wallTex.repeat.x = -1; // seen from inside the cylinder
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(WR, WR, 5.4, 96, 1, true, -0.95, 1.9), new THREE.MeshBasicMaterial({ map: this.wallTex, side: THREE.BackSide, toneMapped: false, fog: false }));
    wall.position.set(0, 3.6, 4); s.add(wall);
    // wall bezel + structure
    const bezelM = new THREE.MeshStandardMaterial({ color: 0x14101f, metalness: 0.8, roughness: 0.35 });
    [0.85, 6.35].forEach((y) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(WR - 0.05, WR - 0.05, 0.25, 96, 1, true, -0.97, 1.94), bezelM); b.material.side = THREE.DoubleSide; b.position.set(0, y, 4); s.add(b); });
    const backWall = new THREE.Mesh(new THREE.CylinderGeometry(WR + 0.6, WR + 0.6, 12, 64, 1, true, -1.3, 2.6), new THREE.MeshStandardMaterial({ color: 0x0b0816, roughness: 0.8, side: THREE.BackSide }));
    backWall.position.set(0, 5, 4); s.add(backWall);

    // shared screen textures for the consoles (three kinds)
    this.monTex = [0, 1, 2].map((k) => {
      const c = document.createElement("canvas"); c.width = 384; c.height = 216;
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      return { c, g: c.getContext("2d"), tex, kind: k };
    });

    // curved console rows with monitors and chairs
    const deskM = new THREE.MeshPhysicalMaterial({ color: 0x15111f, roughness: 0.25, metalness: 0.5, clearcoat: 0.8 });
    const ledM = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
    const monBody = new THREE.MeshStandardMaterial({ color: 0x08070d, metalness: 0.7, roughness: 0.3 });
    const chairM = new THREE.MeshStandardMaterial({ color: 0x1a1626, roughness: 0.85 });
    const chairMetal = new THREE.MeshStandardMaterial({ color: 0x55526a, metalness: 0.9, roughness: 0.3 });
    const deskTop = new RoundedBoxGeometry(2.1, 0.08, 1.0, 3, 0.03);
    const deskFront = new THREE.BoxGeometry(2.1, 0.9, 0.06);
    const monGeo = new RoundedBoxGeometry(0.92, 0.56, 0.05, 2, 0.02);
    const scrGeo = new THREE.PlaneGeometry(0.86, 0.5);
    const seatGeo = new RoundedBoxGeometry(0.62, 0.12, 0.6, 3, 0.05);
    const backGeo = new RoundedBoxGeometry(0.6, 0.78, 0.1, 3, 0.05);
    let n = 0;
    [[9.5, 8, 0.85], [6.0, 6, 0.95]].forEach(([rad, count, spread], row) => {
      for (let i = 0; i < count; i++) {
        const a = Math.PI + (i - (count - 1) / 2) * (spread / (count - 1)) * 1.6;
        const x = Math.sin(a) * rad, z = 4 + Math.cos(a) * rad * -1;
        const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.lookAt(0, 0, -26); s.add(grp);
        const top = new THREE.Mesh(deskTop, deskM); top.position.y = 0.92; top.castShadow = top.receiveShadow = true; grp.add(top);
        const front = new THREE.Mesh(deskFront, deskM); front.position.set(0, 0.46, 0.5); grp.add(front);
        const led = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.015, 0.015), ledM); led.position.set(0, 0.88, 0.52); grp.add(led);
        [-0.5, 0.5].forEach((dx, k) => {
          const mon = new THREE.Mesh(monGeo, monBody); mon.position.set(dx, 1.32, -0.25); mon.rotation.x = -0.08; mon.rotation.y = -dx * 0.25; grp.add(mon);
          const tx = this.monTex[(n + k + row) % 3];
          const scr = new THREE.Mesh(scrGeo, new THREE.MeshBasicMaterial({ map: tx.tex, toneMapped: false }));
          scr.position.set(0, 0, 0.027); mon.add(scr);
          const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.32, 8), chairMetal); stand.position.set(dx, 1.1, -0.28); grp.add(stand);
        });
        // chair
        const ch = new THREE.Group(); ch.position.set(0, 0, 1.15); grp.add(ch);
        const seat = new THREE.Mesh(seatGeo, chairM); seat.position.y = 0.5; ch.add(seat);
        const back = new THREE.Mesh(backGeo, chairM); back.position.set(0, 0.92, 0.28); back.rotation.x = 0.12; ch.add(back);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), chairMetal); post.position.y = 0.24; ch.add(post);
        for (let l = 0; l < 5; l++) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.32), chairMetal); leg.position.set(Math.sin(l * 1.256) * 0.16, 0.03, Math.cos(l * 1.256) * 0.16); leg.rotation.y = l * 1.256; ch.add(leg); }
        ch.rotation.y = (Math.random() - 0.5) * 0.4;
        n += 2;
      }
    });

    // ceiling: light strips + beams of light
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: 0x07050e, roughness: 0.9 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 7.6; s.add(ceil);
    this.beams = [];
    for (let i = -2; i <= 2; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 16), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xd8c4ff : 0x9fd8ff }));
      strip.position.set(i * 3.4, 7.55, 2); s.add(strip);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 1.6, 7.4, 24, 1, true), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xa855f7 : 0x4fc3ff, transparent: true, opacity: 0.035, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.set(i * 3.4, 3.8, -1 + Math.abs(i)); s.add(beam); this.beams.push(beam);
    }
    // lights
    s.add(new THREE.HemisphereLight(0x6f5cff, 0x05030c, 0.25));
    const spot = new THREE.SpotLight(0xd8c4ff, 120, 30, 0.7, 0.6, 1.5); spot.position.set(0, 7.4, 0); spot.target.position.set(0, 0, 6); spot.castShadow = !LOW_POWER; s.add(spot, spot.target);
    const wallGlow = new THREE.PointLight(0x7f5cff, 40, 22, 1.6); wallGlow.position.set(0, 3.5, 13); s.add(wallGlow);
    const cyanFill = new THREE.PointLight(0x00c8ff, 18, 18, 1.6); cyanFill.position.set(-7, 2, 6); s.add(cyanFill);

    // dust in the light
    const dn = LOW_POWER ? 300 : 900, pos = new Float32Array(dn * 3);
    for (let i = 0; i < dn; i++) pos.set([(Math.random() - 0.5) * 24, Math.random() * 7.4, Math.random() * 18 - 6], i * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xe5d8ff, size: 0.03, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.add(this.dust);

    if (!LOW_POWER) {
      this.composer = new EffectComposer(r);
      this.composer.addPass(new RenderPass(s, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0.7));
      this.composer.addPass(new OutputPass());
    }
    store.subscribe((st) => (this.state = st));
    this.mouse = new THREE.Vector2();
    addEventListener("pointermove", (e) => this.mouse.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1), { passive: true });
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => (e.isIntersecting ? this.start() : this.stop())).observe(canvas);
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w) return;
    this.renderer.setSize(w, h, false); this.composer?.setSize(w, h);
    this.camera.aspect = w / h; this.camera.fov = w / h < 1 ? 62 : 42; this.camera.updateProjectionMatrix();
  }
  start() { if (this.running) return; this.running = true; this.loop(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  loop() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(() => this.loop());
    const t = this.clock.getElapsedTime(), m = REDUCED ? 0 : 1;
    // screens repaint at ~12 fps (cheap, and reads like real monitors)
    if (!this._last || t - this._last > 0.16) {
      this._last = t;
      paintWall(this.wallG, 2048, 560, this.state, t);
      this.wallTex.needsUpdate = true;
      this.monTex.forEach((mt, k) => { paintMonitor(mt.g, 384, 216, this.state, t, mt.kind, k); mt.tex.needsUpdate = true; });
    }
    // slow dolly across the room toward the wall
    const a = Math.sin(t * 0.06 * m) * 0.35;
    this.camera.position.set(Math.sin(a) * 6 + this.mouse.x * 0.6, 3.4 - this.mouse.y * 0.25, -7 + Math.cos(a) * 0.8);
    this.camera.lookAt(Math.sin(a) * 2, 1.6, 14);
    this.beams.forEach((b, i) => (b.material.opacity = 0.03 + Math.sin(t * 0.7 + i) * 0.012));
    this.dust.rotation.y = t * 0.01 * m; this.dust.position.y = Math.sin(t * 0.2) * 0.1 * m;
    this.composer ? this.composer.render() : this.renderer.render(this.scene, this.camera);
  }
}
