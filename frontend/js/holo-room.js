// =====================================================================
// holo-room.js — the control-room hologram behind the Energy
// Intelligence Center: a wireframe landscape with wind turbines, solar
// arrays and transmission pylons, energy pulses running along the lines,
// and a rotating core. Turbine speed follows the real overall grid
// utilisation from the C++ state.
// =====================================================================
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { store, summary } from "./api.js";
import { LOW_POWER } from "./scenes.js";

const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const CYAN = 0x00f0ff, BLUE = 0x00c8ff, PURPLE = 0xa855f7, YELLOW = 0xffd600;
const lineMat = (c, o = 0.8) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
const fillMat = (c, o = 0.06) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

function holo(geo, color, fill = 0.05, edge = 0.85) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, fillMat(color, fill)));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), lineMat(color, edge)));
  return g;
}
const height = (x, z) => Math.sin(x * 0.18) * 1.1 + Math.cos(z * 0.22 + x * 0.05) * 0.9 + Math.sin((x + z) * 0.07) * 1.4;

function turbine(color) {
  const t = new THREE.Group();
  t.add(holo(new THREE.CylinderGeometry(0.08, 0.2, 6, 8, 1, true), color, 0.04));
  const nac = holo(new THREE.BoxGeometry(0.4, 0.35, 0.9), color, 0.1); nac.position.set(0, 3.05, 0.1); t.add(nac);
  const rotor = new THREE.Group(); rotor.position.set(0, 3.05, 0.6); t.add(rotor);
  for (let i = 0; i < 3; i++) {
    const blade = holo(new THREE.BoxGeometry(0.18, 2.9, 0.04).translate(0, 1.45, 0), color, 0.12);
    blade.rotation.z = (i / 3) * Math.PI * 2; rotor.add(blade);
  }
  rotor.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })));
  t.userData.rotor = rotor;
  return t;
}

function pylon(color) {
  const p = new THREE.Group();
  const pts = [];
  const h = 5, base = 0.9, top = 0.25;
  const levels = 6;
  for (let l = 0; l <= levels; l++) {
    const y = (l / levels) * h, w = base + (top - base) * (l / levels);
    const sq = [[-w, -w], [w, -w], [w, w], [-w, w]];
    for (let i = 0; i < 4; i++) { const a = sq[i], b = sq[(i + 1) % 4]; pts.push(a[0], y, a[1], b[0], y, b[1]); }
    if (l < levels) {
      const y2 = ((l + 1) / levels) * h, w2 = base + (top - base) * ((l + 1) / levels);
      const sq2 = [[-w2, -w2], [w2, -w2], [w2, w2], [-w2, w2]];
      for (let i = 0; i < 4; i++) { pts.push(sq[i][0], y, sq[i][1], sq2[i][0], y2, sq2[i][1]); pts.push(sq[i][0], y, sq[i][1], sq2[(i + 1) % 4][0], y2, sq2[(i + 1) % 4][1]); }
    }
  }
  [[4.2, 2.2], [4.9, 1.6]].forEach(([y, w]) => pts.push(-w, y, 0, w, y, 0));
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  p.add(new THREE.LineSegments(geo, lineMat(color, 0.7)));
  p.userData.arms = [new THREE.Vector3(-2.2, 4.2, 0), new THREE.Vector3(2.2, 4.2, 0), new THREE.Vector3(-1.6, 4.9, 0), new THREE.Vector3(1.6, 4.9, 0)];
  return p;
}

export class HoloRoom {
  constructor(canvas) {
    if (!canvas) return;
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW_POWER, alpha: true }));
    r.setPixelRatio(Math.min(devicePixelRatio, LOW_POWER ? 1 : 1.5));
    const s = (this.scene = new THREE.Scene());
    s.fog = new THREE.Fog(0x030b18, 22, 70);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    this.clock = new THREE.Clock();
    this.speed = 0.6;

    // terrain
    const terr = new THREE.PlaneGeometry(90, 60, LOW_POWER ? 45 : 90, LOW_POWER ? 30 : 60); terr.rotateX(-Math.PI / 2);
    const tp = terr.attributes.position;
    for (let i = 0; i < tp.count; i++) tp.setY(i, height(tp.getX(i), tp.getZ(i)) - 2);
    terr.computeVertexNormals();
    s.add(new THREE.Mesh(terr, new THREE.MeshBasicMaterial({ color: BLUE, wireframe: true, transparent: true, opacity: 0.09, depthWrite: false })));
    const dotsGeo = new THREE.BufferGeometry().setAttribute("position", tp.clone());
    s.add(new THREE.Points(dotsGeo, new THREE.PointsMaterial({ color: CYAN, size: 0.06, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })));

    // wind farm (left ridge)
    this.turbines = [];
    [[-24, -10], [-19, -15], [-28, -2], [-15, -6], [-22, 4]].forEach(([x, z], i) => {
      const t = turbine(i % 2 ? CYAN : BLUE); t.position.set(x, height(x, z) - 2, z); t.rotation.y = 0.5; t.userData.rotor.rotation.z = i; s.add(t); this.turbines.push(t);
    });

    // solar arrays (right)
    this.panels = [];
    [[16, -8], [22, -4], [18, 3]].forEach(([cx, cz], f) => {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
        const x = cx + i * 1.6, z = cz + j * 1.3;
        const p = holo(new THREE.BoxGeometry(1.4, 0.04, 0.9), f === 1 ? PURPLE : BLUE, 0.16, 0.7);
        p.position.set(x, height(x, z) - 1.5, z); p.rotation.x = -0.5; s.add(p); this.panels.push(p);
      }
    });

    // pylons + catenary lines with pulses running along them
    const pylons = [[-12, -14], [-4, -16], [4, -16], [12, -14]].map(([x, z]) => { const p = pylon(PURPLE); p.position.set(x, height(x, z) - 2, z); s.add(p); return p; });
    this.pulses = [];
    const pulseGeo = new THREE.SphereGeometry(0.11, 8, 8);
    for (let k = 0; k < pylons.length - 1; k++) for (let a = 0; a < 4; a++) {
      const A = pylons[k].position.clone().add(pylons[k].userData.arms[a]);
      const B = pylons[k + 1].position.clone().add(pylons[k + 1].userData.arms[a]);
      const mid = A.clone().lerp(B, 0.5); mid.y -= 1.2;
      const curve = new THREE.QuadraticBezierCurve3(A, mid, B);
      s.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(30)), lineMat(a < 2 ? CYAN : BLUE, 0.6)));
      const dot = new THREE.Mesh(pulseGeo, new THREE.MeshBasicMaterial({ color: a % 2 ? YELLOW : 0xffffff })); s.add(dot);
      this.pulses.push({ curve, dot, k: Math.random(), v: 0.18 + Math.random() * 0.15 });
    }

    // central energy core
    const core = (this.core = new THREE.Group()); core.position.set(0, 0, -4); s.add(core);
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4 + i * 0.7, 0.025, 6, 96), new THREE.MeshBasicMaterial({ color: i % 2 ? PURPLE : CYAN, transparent: true, opacity: 0.6 - i * 0.08, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = Math.PI / 2 + (i % 2 ? 0.25 : -0.2); ring.position.y = 1 + i * 0.6; core.add(ring);
    }
    core.add(holo(new THREE.CylinderGeometry(0.5, 1.6, 6, 6, 4, true), CYAN, 0.04, 0.5));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 8, 8), new THREE.MeshBasicMaterial({ color: 0xbff6ff, transparent: true, opacity: 0.35 })); beam.position.y = 4; core.add(beam);
    this.coreGem = holo(new THREE.OctahedronGeometry(1.1, 0), YELLOW, 0.12, 1); this.coreGem.position.y = 4.2; core.add(this.coreGem);

    if (!LOW_POWER) {
      this.composer = new EffectComposer(r);
      this.composer.addPass(new RenderPass(s, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.5, 0.1));
      this.composer.addPass(new OutputPass());
    }
    store.subscribe((st) => { const u = summary(st).util; this.speed = 0.25 + (u / 100) * 1.6; });
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => (e.isIntersecting ? this.start() : this.stop())).observe(canvas);
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w) return;
    this.renderer.setSize(w, h, false); this.composer?.setSize(w, h);
    this.camera.aspect = w / h; this.camera.fov = w / h < 1 ? 70 : 42; this.camera.updateProjectionMatrix();
  }
  start() { if (this.running) return; this.running = true; this.clock.getDelta(); this.loop(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  loop() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(() => this.loop());
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime;
    const m = REDUCED ? 0 : 1;
    const a = t * 0.04 * m;
    this.camera.position.set(Math.sin(a) * 30, 10 + Math.sin(t * 0.2) * 0.6 * m, Math.cos(a) * 30);
    this.camera.lookAt(0, -7, -4);
    this.turbines.forEach((tb) => (tb.userData.rotor.rotation.z -= dt * this.speed * 2.2 * m));
    this.core.rotation.y += dt * 0.3 * m;
    this.coreGem.rotation.y -= dt * 0.9 * m;
    this.pulses.forEach((p) => { p.k = (p.k + dt * p.v * this.speed * m) % 1; p.dot.position.copy(p.curve.getPoint(p.k)); });
    // a sweep of light across the solar fields
    this.panels.forEach((p) => { const k = Math.max(0, Math.sin(t * 1.4 * m - p.position.x * 0.35)); p.children[0].material.opacity = 0.08 + k * 0.3; });
    this.composer ? this.composer.render() : this.renderer.render(this.scene, this.camera);
  }
}
