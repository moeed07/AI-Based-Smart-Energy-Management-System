// =====================================================================
// ai-assistant.js — VOLT, the energy intelligence assistant (Operation 08).
// A polished silver-and-black helmet robot with a glowing visor face, a
// hexagonal chest core and a hologram of the live grid floating over its
// raised hand. VOLT presents the result of
// Loadoptimizer::recommendLoadDistribution() called on the Max-Heap root,
// exactly as the C++ menu does. Its sentences are templates filled with
// the C++ values; no model is involved.
// =====================================================================
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { api, store, round, themeFor, uniqueEdges, util } from "./api.js";
import { LOW_POWER, DPR } from "./scenes.js";
import { sound } from "./sound.js";

const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s) => document.querySelector(s);
const CYAN = 0x00f0ff, BLUE = 0x00c8ff, PURPLE = 0xa855f7;

const silver = () => new THREE.MeshPhysicalMaterial({ color: 0x8e97a8, metalness: 1, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08 });
const black = () => new THREE.MeshPhysicalMaterial({ color: 0x07090f, metalness: 0.7, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 });
const glow = (c, i = 2) => new THREE.MeshStandardMaterial({ color: 0, emissive: new THREE.Color(c), emissiveIntensity: i });

/** Visor face: a canvas drawn each frame (eyes, blink, talking waveform). */
class Face {
  constructor() {
    this.c = document.createElement("canvas"); this.c.width = 512; this.c.height = 256;
    this.g = this.c.getContext("2d");
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.level = 0; this.talk = 0; this.look = 0; this.mood = "idle";
  }
  draw(t) {
    const g = this.g, W = 512, H = 256;
    g.clearRect(0, 0, W, H);
    const a = 0.35 + this.level * 0.65;
    const blink = (t % 4.2) < 0.12 ? 0.12 : 1;
    const eyeCol = this.mood === "alert" ? "255,214,0" : this.mood === "ok" ? "61,220,151" : "0,220,255";
    g.shadowColor = `rgba(${eyeCol},1)`; g.shadowBlur = 28;
    g.fillStyle = `rgba(${eyeCol},${a})`;
    [-1, 1].forEach((s) => {
      const cx = W / 2 + s * 92 + this.look * 26, cy = 104, w = 92, h = 34 * blink;
      g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); g.fill();
    });
    // mouth: a waveform while VOLT talks, a calm line otherwise
    g.strokeStyle = `rgba(168,85,247,${0.4 + this.level * 0.6})`; g.shadowColor = "rgba(168,85,247,1)"; g.lineWidth = 5;
    g.beginPath();
    for (let x = 0; x <= 160; x += 4) {
      const amp = this.talk * (10 + 8 * Math.sin(t * 23 + x * 0.3)) * Math.sin((x / 160) * Math.PI);
      const y = 178 + Math.sin(t * 17 + x * 0.21) * amp;
      x === 0 ? g.moveTo(W / 2 - 80 + x, y) : g.lineTo(W / 2 - 80 + x, y);
    }
    g.stroke();
    // scanlines
    g.shadowBlur = 0; g.fillStyle = "rgba(0,0,0,0.25)";
    for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
    this.tex.needsUpdate = true;
  }
}

function buildRobot() {
  const bot = new THREE.Group();
  const S = silver(), B = black();

  // ---- helmet
  const head = new THREE.Group(); head.position.y = 2.45; bot.add(head);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.78, 64, 48), S); shell.scale.set(1, 1.04, 1.02); head.add(shell);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.8, 64, 32, Math.PI / 2 - 1.0, 2.0, 0.85, 1.25), B); visor.scale.set(1, 1.04, 1.02); head.add(visor);
  const face = new Face();
  const faceMesh = new THREE.Mesh(new THREE.SphereGeometry(0.805, 64, 32, Math.PI / 2 - 0.82, 1.64, 0.95, 1.05), new THREE.MeshBasicMaterial({ map: face.tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  faceMesh.scale.set(1, 1.04, 1.02); head.add(faceMesh);
  // crest fin + ear pods
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.9), B); fin.position.set(0, 0.78, -0.05); head.add(fin);
  const finGlow = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.025, 0.7), glow(CYAN, 3)); finGlow.position.set(0, 0.86, 0); head.add(finGlow);
  [-1, 1].forEach((s) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.16, 6), B); pod.rotation.z = Math.PI / 2; pod.position.x = s * 0.8; head.add(pod);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 6), S); cap.rotation.z = Math.PI / 2; cap.position.x = s * 0.9; head.add(cap);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.014, 6, 6), glow(PURPLE, 3)); ring.rotation.y = Math.PI / 2; ring.position.x = s * 0.885; head.add(ring);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.5, 6), S); ant.position.set(s * 0.86, 0.3, -0.1); ant.rotation.z = -s * 0.25; head.add(ant);
  });

  // ---- neck
  for (let i = 0; i < 3; i++) { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.2 - i * 0.02, 0.22 - i * 0.02, 0.08, 20), i % 2 ? S : B); n.position.y = 1.62 + i * 0.09; bot.add(n); }

  // ---- torso: silver chest plate over a black core frame
  const torsoPts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; torsoPts.push(new THREE.Vector2(0.38 + Math.sin(t * Math.PI * 0.85) * 0.42 + (t > 0.85 ? -(t - 0.85) * 2 : 0), t * 1.3)); }
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 64), B); torso.position.y = 0.3; torso.scale.z = 0.72; bot.add(torso);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.78, 48, 24, Math.PI / 2 - 1.1, 2.2, 0.55, 1.0), S); chest.position.set(0, 1.0, 0.02); chest.scale.set(1.02, 0.9, 0.78); bot.add(chest);
  const abs = []; for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.46 - i * 0.06, 0.12, 0.16), S); p.position.set(0, 0.66 - i * 0.16, 0.42 - i * 0.03); bot.add(p); abs.push(p); }
  // hexagonal core
  const coreFrame = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 6), S); coreFrame.position.set(0, 1.12, 0.6); coreFrame.rotation.z = Math.PI / 6; bot.add(coreFrame);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 6), glow(CYAN, 2)); core.rotation.x = Math.PI / 2; core.rotation.y = Math.PI / 6; core.position.set(0, 1.12, 0.6); bot.add(core);
  const coreInner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), glow(0xffffff, 3)); coreInner.position.set(0, 1.12, 0.66); bot.add(coreInner);
  const coreLight = new THREE.PointLight(CYAN, 2, 3); coreLight.position.set(0, 1.12, 0.9); bot.add(coreLight);
  // shoulder pads
  [-1, 1].forEach((s) => {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), S); pad.position.set(s * 0.86, 1.48, 0); pad.scale.set(1.2, 0.8, 1); pad.rotation.z = -s * 0.35; bot.add(pad);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.012, 6, 40, Math.PI), glow(PURPLE, 2.5)); stripe.position.set(s * 0.86, 1.48, 0); stripe.rotation.set(0, Math.PI / 2, -s * 0.35); stripe.scale.set(1, 0.8, 1.2); bot.add(stripe);
  });

  // ---- arms (left relaxed, right raised with palm up holding the hologram)
  const mkArm = (s) => {
    const arm = new THREE.Group(); arm.position.set(s * 0.9, 1.42, 0);
    arm.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), B));
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.42, 8, 16), S); upper.position.y = -0.34; arm.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.66; arm.add(elbow);
    elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 12), B));
    const eg = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 6, 24), glow(CYAN, 2.5)); eg.rotation.x = Math.PI / 2; elbow.add(eg);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.36, 8, 16), S); fore.position.y = -0.3; elbow.add(fore);
    const hand = new THREE.Group(); hand.position.y = -0.58; elbow.add(hand);
    hand.add(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.09), B));
    for (let f = 0; f < 4; f++) { const fg = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.08, 4, 6), B); fg.position.set(-0.06 + f * 0.04, -0.1, 0.01); hand.add(fg); }
    const palm = new THREE.Mesh(new THREE.CircleGeometry(0.045, 6), glow(CYAN, 3)); palm.position.z = 0.047; hand.add(palm);
    bot.add(arm); return { arm, elbow, hand, s };
  };
  const armL = mkArm(-1), armR = mkArm(1);
  armL.arm.rotation.z = -0.12; armL.elbow.rotation.x = -0.25;
  armR.arm.rotation.set(-0.55, 0, 0.35); armR.elbow.rotation.set(-1.35, 0, -0.2);

  // ---- hips + hover skirt
  const hip = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.3, 6), S); hip.position.y = 0.2; bot.add(hip);
  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.55, 6, 1, true), B); skirt.rotation.x = Math.PI; skirt.position.y = -0.2; bot.add(skirt);
  const thruster = new THREE.Mesh(new THREE.CircleGeometry(0.16, 6), glow(CYAN, 3)); thruster.rotation.x = Math.PI / 2; thruster.position.y = -0.47; bot.add(thruster);
  const plume = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 16, 1, true), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); plume.position.y = -0.95; bot.add(plume);

  // ---- electric particles orbiting
  const n = LOW_POWER ? 160 : 460, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = 1.1 + Math.random() * 1.8; pos.set([Math.cos(a) * r, Math.random() * 3.6 - 0.6, Math.sin(a) * r], i * 3); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const sparks = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x7fe7ff, size: 0.035, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
  bot.add(sparks);

  return { bot, head, face, core, coreInner, coreLight, armL, armR, sparks, thruster, plume, finGlow };
}

/** The hologram VOLT holds: the four zones and the real graph edges. */
function buildHolo(state) {
  const g = new THREE.Group();
  const L = { 101: [-1, -0.7], 102: [1, -0.7], 103: [-1, 0.7], 104: [1, 0.7] };
  const disc = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.5, 48), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.6, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); disc.rotation.x = -Math.PI / 2; g.add(disc);
  const grid = new THREE.GridHelper(2.6, 10, CYAN, BLUE); grid.material.transparent = true; grid.material.opacity = 0.18; g.add(grid);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.08, 1.1, 32, 1, true), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.025, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); cone.position.y = -0.55; g.add(cone);
  const nodes = new Map();
  state.zones.forEach((z, i) => {
    const [x, zz] = L[z.id] || [Math.cos(i) * 1.1, Math.sin(i) * 1.1];
    const h = 0.15 + (util(z) / 100) * 0.7; // bar height = utilisation from the C++ state
    const col = new THREE.Color(themeFor(z.id).accent);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.18).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    bar.position.set(x, 0, zz); g.add(bar);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.18, h, 0.18).translate(0, h / 2, 0)), new THREE.LineBasicMaterial({ color: col })); edge.position.copy(bar.position); g.add(edge);
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), new THREE.MeshStandardMaterial({ color: 0, emissive: col, emissiveIntensity: 1.2 }));
    m.position.set(x, h + 0.14, zz); g.add(m); nodes.set(z.id, m);
  });
  const lines = [];
  uniqueEdges(state).forEach((e) => {
    const a = nodes.get(e.a), b = nodes.get(e.b); if (!a || !b) return;
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a.position, b.position]), new THREE.LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0.35 }));
    l.userData.edge = e; g.add(l); lines.push(l);
  });
  const flowN = 10;
  const flow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshBasicMaterial({ color: 0x3ddc97 }), flowN); flow.visible = false; g.add(flow);
  return { g, nodes, lines, flow, flowN };
}

export class Volt {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }));
    r.setPixelRatio(LOW_POWER ? 1 : DPR);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    const s = (this.scene = new THREE.Scene());
    s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture;
    s.environmentIntensity = 0.45;
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    this.camera.position.set(0.45, 1.95, 5.7);
    this.camera.lookAt(0.35, 1.45, 0);
    const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(3, 5, 5); s.add(key);
    const rimP = new THREE.PointLight(PURPLE, 40, 12); rimP.position.set(-3, 3, -2); s.add(rimP);
    const rimB = new THREE.PointLight(BLUE, 40, 12); rimB.position.set(3.2, 2, -2); s.add(rimB);
    const under = new THREE.PointLight(CYAN, 8, 6); under.position.set(0, -1, 1.5); s.add(under);

    // floor ring platform
    const plat = new THREE.Group(); plat.position.y = -1.35; s.add(plat);
    plat.add(new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.14, 6), new THREE.MeshPhysicalMaterial({ color: 0x0b1222, metalness: 0.9, roughness: 0.25, clearcoat: 1 })));
    [2.0, 2.45, 2.9].forEach((rad, i) => { const rr = new THREE.Mesh(new THREE.TorusGeometry(rad, i ? 0.008 : 0.02, 6, i ? 120 : 6), glow(i === 1 ? PURPLE : CYAN, 2.5)); rr.rotation.x = Math.PI / 2; rr.position.y = 0.08; plat.add(rr); });
    this.platRings = plat.children.slice(1);

    this.R = buildRobot(); s.add(this.R.bot);
    if (!LOW_POWER) {
      this.composer = new EffectComposer(r);
      this.composer.addPass(new RenderPass(s, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.45, 0.4, 0.82));
      this.composer.addPass(new OutputPass());
    }
    this.mouse = new THREE.Vector2();
    addEventListener("pointermove", (e) => this.mouse.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1), { passive: true });
    this.clock = new THREE.Clock();
    this.level = 0.3; // 0 dormant → 1 fully active
    this.talk = 0;
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => (e.isIntersecting ? this.start() : this.stop())).observe(canvas);
    store.subscribe((st) => this.setGrid(st));
    this.resize();
  }

  setGrid(state) {
    if (this.holo) this.R.bot.remove(this.holo.g);
    this.holo = buildHolo(state);
    this.holo.g.scale.setScalar(0.56);
    this.holo.g.position.set(1.25, 2.05, 0.75); // floating over the raised right palm
    this.R.bot.add(this.holo.g);
  }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w) return;
    this.renderer.setSize(w, h, false); this.composer?.setSize(w, h);
    this.camera.aspect = w / h; this.camera.fov = w / h < 0.9 ? 44 : 32; this.camera.updateProjectionMatrix();
  }
  start() { if (this.running) return; this.running = true; this.loop(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  loop() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(() => this.loop());
    const t = this.clock.getElapsedTime(), R = this.R, k = this.level, m = REDUCED ? 0 : 1;
    R.bot.position.y = Math.sin(t * 1.3) * 0.07 * m;
    R.bot.rotation.y += ((this.mouse.x * 0.25 - 0.18) - R.bot.rotation.y) * 0.04;
    R.head.rotation.y += ((this.mouse.x * 0.4) - R.head.rotation.y) * 0.06;
    R.head.rotation.x += ((this.mouse.y * 0.15) - R.head.rotation.x) * 0.06;
    R.face.level = k; R.face.talk = this.talk; R.face.look = this.mouse.x * 0.6;
    R.face.draw(t);
    R.core.material.emissiveIntensity = 1.2 + k * 3 + Math.sin(t * 3) * 0.4;
    R.coreInner.rotation.set(t, t * 1.4, 0); R.coreLight.intensity = 1 + k * 4;
    R.sparks.rotation.y = t * (0.1 + k * 0.6) * m; R.sparks.material.opacity = 0.15 + k * 0.6;
    R.plume.scale.y = 0.85 + Math.sin(t * 20) * 0.08; R.finGlow.material.emissiveIntensity = 1.5 + k * 3;
    R.armR.arm.rotation.x = -0.55 - k * 0.15 + Math.sin(t * 1.1) * 0.03 * m;
    this.platRings.forEach((rr, i) => (rr.rotation.z = t * (i % 2 ? -0.3 : 0.2) * m));
    if (this.holo) {
      this.holo.g.rotation.y = t * 0.5 * m;
      // keep the hologram floating just above the raised palm
      R.armR.hand.getWorldPosition(this._v ??= new THREE.Vector3()); R.bot.worldToLocal(this._v);
      this.holo.g.position.set(this._v.x, this._v.y + 0.42 + Math.sin(t * 1.6) * 0.04 * m, this._v.z);
      this.holo.nodes.forEach((n) => (n.rotation.y = t * 2));
      if (this.flowFrom) {
        const a = this.holo.nodes.get(this.flowFrom)?.position, b = this.holo.nodes.get(this.flowTo)?.position, mm = new THREE.Matrix4();
        if (a && b) { for (let i = 0; i < this.holo.flowN; i++) { mm.setPosition(a.clone().lerp(b, (t * 0.6 + i / this.holo.flowN) % 1)); this.holo.flow.setMatrixAt(i, mm); } this.holo.flow.instanceMatrix.needsUpdate = true; }
      }
    }
    this.composer ? this.composer.render() : this.renderer.render(this.scene, this.camera);
  }

  // ------------------------------------------------------------ analysis sequence
  async run() {
    if (this.busy) return; this.busy = true;
    const btn = $("#voltRun"); btn.disabled = true;
    const steps = [...document.querySelectorAll("#voltSteps span")];
    const on = (i) => steps.forEach((s, j) => s.classList.toggle("is-on", j <= i));
    const speech = $("#voltSpeech");
    const fields = ["vTarget", "vUtil", "vStatus", "vExcess", "vReceiver", "vTransfer", "vLoss"];
    fields.forEach((f) => { $("#" + f).textContent = "…"; $("#" + f).className = ""; });
    const wait = (ms) => new Promise((r) => setTimeout(r, REDUCED ? 0 : ms));
    const say = async (text) => {
      if (REDUCED) { speech.textContent = text; return; }
      this.talk = 1;
      speech.innerHTML = '<span class="caret"></span>';
      for (let i = 1; i <= text.length; i += 2) { speech.innerHTML = text.slice(0, i) + '<span class="caret"></span>'; await wait(14); }
      speech.textContent = text;
      this.talk = 0;
    };
    this.flowFrom = null; this.R.face.mood = "idle"; if (this.holo) this.holo.flow.visible = false;
    try {
      // 1 · activate
      on(0); sound.activate();
      const req = api.recommend(); // runs the C++ Graph + Max-Heap recommendation
      window.gsap ? gsap.to(this, { level: 1, duration: 1.2, ease: "power2.out" }) : (this.level = 1);
      await say("Activating. Reading the Max-Heap root…");
      const r = await req;
      const rec = r.recommendation || {};
      const target = r.target;
      this.setGrid(r.state);
      const H = this.holo;
      // 2 · heap root
      on(1);
      const tn = H.nodes.get(target.id);
      if (tn) { tn.material.emissive.set(0xffd600); tn.material.emissiveIntensity = 4; window.gsap && gsap.fromTo(tn.scale, { x: 1, y: 1, z: 1 }, { x: 1.8, y: 1.8, z: 1.8, yoyo: true, repeat: 3, duration: 0.25 }); }
      $("#vTarget").textContent = `${target.name} (${target.id})`;
      $("#vUtil").textContent = `${round(rec.usagePercent ?? util(target), 1)}%`;
      await wait(700);
      // 3 · scan edges
      on(2); const scan = $("#voltScan"); scan.classList.remove("is-on"); void scan.offsetWidth; scan.classList.add("is-on");
      for (const l of H.lines) { if (l.userData.edge.a === target.id || l.userData.edge.b === target.id) { l.material.opacity = 1; l.material.color.set(0x00f0ff); sound.click(); await wait(380); } }
      // 4 · recommendation
      on(3); sound.ai();
      const st = $("#vStatus");
      if (rec.status === "normal") {
        st.textContent = "Normal · below 80%"; st.className = "is-ok"; this.R.face.mood = "ok";
        ["vExcess", "vReceiver", "vTransfer", "vLoss"].forEach((f) => ($("#" + f).textContent = "Not required"));
        await say(`${target.name} is the highest-load zone at ${round(rec.usagePercent, 1)}% of capacity, which is under the 80% trigger. No load shifting is required.`);
      } else if (rec.status === "shift") {
        this.R.face.mood = "alert"; st.textContent = rec.usagePercent > 100 ? "Over capacity" : "Above safe threshold"; st.className = rec.usagePercent > 100 ? "is-bad" : "is-warn";
        $("#vExcess").textContent = `${rec.excessLoad} kW above 75% line`; $("#vExcess").className = "is-warn";
        $("#vReceiver").textContent = `${rec.receiverName} (${rec.receiverId})`; $("#vReceiver").className = "is-ok";
        $("#vTransfer").textContent = `${rec.transferAmount} kW`;
        $("#vLoss").textContent = `${rec.transmissionLoss}% on the ${target.id}–${rec.receiverId} line · about ${round(rec.transferAmount * rec.transmissionLoss / 100, 2)} kW lost in transit`;
        const rn = H.nodes.get(rec.receiverId); if (rn) { rn.material.emissive.set(0x3ddc97); rn.material.emissiveIntensity = 4; }
        H.lines.forEach((l) => { const e = l.userData.edge; const hit = (e.a === target.id && e.b === rec.receiverId) || (e.b === target.id && e.a === rec.receiverId); l.material.color.set(hit ? 0x3ddc97 : 0x00c8ff); l.material.opacity = hit ? 1 : 0.2; });
        this.flowFrom = target.id; this.flowTo = rec.receiverId; H.flow.visible = true;
        await say(`${target.name} is running at ${round(rec.usagePercent, 1)}% of capacity, ${rec.excessLoad} kW above its 75% safe level. I recommend shifting ${rec.transferAmount} kW to ${rec.receiverName}: it has spare capacity and the lowest-loss connected line, at ${rec.transmissionLoss}%.`);
      } else if (rec.status === "no-capacity") {
        st.textContent = "Overloaded · no spare neighbour"; st.className = "is-bad"; this.R.face.mood = "alert";
        ["vExcess", "vReceiver", "vTransfer", "vLoss"].forEach((f) => ($("#" + f).textContent = "—"));
        $("#vReceiver").textContent = "None available"; $("#vReceiver").className = "is-bad";
        sound.alert();
        await say(`Warning: ${target.name} is at ${round(rec.usagePercent, 1)}% of capacity, but none of its connected zones is below 80% of its own capacity. No transfer can be recommended.`);
      } else {
        st.textContent = "Unavailable"; st.className = "is-bad";
        await say("I could not read a recommendation from the engine output.");
      }
      $("#voltConsole").textContent = r.console;
      $("#voltConsole").classList.toggle("is-demo", r.source === "demo");
    } catch (e) {
      await say(`The analysis failed: ${e.message}`);
    } finally {
      this.busy = false; btn.disabled = false;
      window.gsap && gsap.to(this, { level: 0.45, duration: 2, delay: 1.5 });
    }
  }
}
