// =====================================================================
// scenes.js — the GLOBAL ENERGY GRID as a living photo wall.
// Each zone is a real night photograph turned into a relief: a dense
// plane whose vertices are pushed forward by the image's own brightness,
// so lit buildings stand out and shift with parallax. A shader grades it
// in the zone's colours, makes the city lights twinkle, sweeps a band of
// light across it and draws a glowing frame whose colour follows the
// zone's load from the C++ engine. Power lines between the photos are the
// weighted graph's real edges, with energy pulses flowing along them.
// =====================================================================
import * as THREE from "three";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { themeFor, util, uniqueEdges, round } from "./api.js";

// render resolution cap shared by every WebGL scene: quality vs. frame time
export const DPR = Math.min(devicePixelRatio || 1, 1.25);
export const LOW_POWER = matchMedia("(max-width: 920px)").matches || (navigator.hardwareConcurrency || 8) <= 4;
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

const PW = 8, PH = 5.3; // photo plane size
const SLOT = { 101: [-4.85, 3.05], 102: [4.85, 3.05], 103: [-4.85, -3.05], 104: [4.85, -3.05] };
const PHOTO = { industrial: "assets/photos/industrial.jpg", commercial: "assets/photos/commercial.jpg", residential: "assets/photos/residential.jpg", university: "assets/photos/university.jpg" };

const vert = /* glsl */ `
  uniform sampler2D uMap; uniform vec2 uCover; uniform float uDepth;
  varying vec2 vUv;
  void main(){
    vUv = uv;
    vec2 cuv = (uv - 0.5) * uCover + 0.5;
    float lum = dot(texture2D(uMap, cuv).rgb, vec3(0.299, 0.587, 0.114));
    // brighter pixels (lit buildings, flares, streets) come forward
    float edge = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.92, uv.x) * smoothstep(0.0, 0.08, uv.y) * smoothstep(1.0, 0.92, uv.y);
    vec3 p = position;
    p.z += smoothstep(0.08, 0.95, lum) * uDepth * edge;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;

const frag = /* glsl */ `
  uniform sampler2D uMap; uniform vec2 uCover; uniform float uTime; uniform vec3 uAccent; uniform vec3 uFrame;
  uniform float uDim; uniform float uHover; uniform float uLoad; uniform float uReveal; uniform vec2 uSize; uniform float uReady;
  varying vec2 vUv;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float roundedBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main(){
    vec2 cuv = (vUv - 0.5) * uCover + 0.5;
    vec3 c = texture2D(uMap, cuv).rgb * uReady;
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
    // grade: lift contrast, push shadows toward the zone colour
    c = pow(c, vec3(1.06)) * 1.12;
    c = mix(c, c * 0.6 + uAccent * 0.2 * (1.0 - lum), 0.5);
    // city lights twinkle
    float cell = hash(floor(cuv * vec2(260.0, 170.0)));
    float tw = 0.84 + 0.3 * sin(uTime * (1.5 + cell * 4.0) + cell * 60.0);
    c *= mix(1.0, tw, smoothstep(0.45, 0.85, lum));
    // a band of light sweeps across the scene
    float band = exp(-pow((vUv.x + vUv.y * 0.6) - fract(uTime * 0.05) * 2.4 + 0.3, 2.0) * 40.0);
    c += uAccent * band * 0.22 * (0.4 + lum);
    // fine scanlines and vignette
    c *= 0.965 + 0.035 * sin(vUv.y * uSize.y * 90.0);
    c *= smoothstep(1.1, 0.4, length((vUv - 0.5) * vec2(1.0, 1.2)));
    // dim when another zone is focused, brighten on hover
    float g = dot(c, vec3(0.33));
    c = mix(c, vec3(g) * 0.35, uDim * 0.75) * (1.0 + uHover * 0.15);
    // rounded frame with a glowing border in the load colour
    vec2 p = (vUv - 0.5) * uSize;
    float d = roundedBox(p, uSize * 0.5, 0.28);
    float alpha = smoothstep(0.02, -0.02, d);
    float border = smoothstep(0.05, 0.0, abs(d + 0.03));
    float glow = exp(-abs(d) * 10.0) * 0.5;
    c += uFrame * (border * (0.9 + uHover) + glow * 0.4 * (0.6 + uLoad));
    // reveal wipe (scroll entrance), bottom to top
    alpha *= smoothstep(vUv.y - 0.12, vUv.y, uReveal - 0.12);
    gl_FragColor = vec4(c, alpha);
  }`;

export class GridScene {
  constructor(canvas, labelsEl) {
    this.canvas = canvas;
    this.labelsEl = labelsEl;
    this.zones = new Map();
    this.cables = [];
    this.focused = null;
    this.hovered = null;
    this.onSelect = () => {};
    this.clock = new THREE.Clock();
    this.introP = 1; this.introZ = 0;
    this._init();
  }

  _init() {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" }));
    r.setPixelRatio(LOW_POWER ? 1 : DPR);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x06040f);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
    this.wall = new THREE.Group(); s.add(this.wall);
    this.labels = new CSS2DRenderer({ element: this.labelsEl });
    this.loader = new THREE.TextureLoader();

    // soft violet haze behind the wall + floating dust
    this.haze = new THREE.Mesh(new THREE.PlaneGeometry(70, 44), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "uniform float uTime; varying vec2 vUv; void main(){ float d = length((vUv-0.5)*vec2(1.4,1.0)); vec3 c = mix(vec3(0.33,0.12,0.6), vec3(0.0,0.4,0.6), vUv.x*0.6+0.2*sin(uTime*0.2)); gl_FragColor = vec4(c, smoothstep(0.55, 0.0, d)*0.3); }",
    }));
    this.haze.position.z = -10; s.add(this.haze);
    const n = LOW_POWER ? 300 : 900, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 44, (Math.random() - 0.5) * 28, (Math.random() - 0.5) * 14], i * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xd9c4ff, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.add(this.dust);

    if (!LOW_POWER) {
      this.composer = new EffectComposer(r);
      this.composer.addPass(new RenderPass(s, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 0.75));
      this.composer.addPass(new OutputPass());
    }

    this.raycaster = new THREE.Raycaster(); this.pointer = new THREE.Vector2(); this.mouse = new THREE.Vector2();
    let down = null;
    this.canvas.addEventListener("pointerdown", (e) => (down = [e.clientX, e.clientY]));
    this.canvas.addEventListener("pointerup", (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const id = this._pick(e); if (id) this.onSelect(id);
    });
    this.canvas.addEventListener("pointermove", (e) => {
      const rc = this.canvas.getBoundingClientRect();
      this.mouse.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
      this.hovered = this._pick(e); this.canvas.style.cursor = this.hovered ? "pointer" : "default";
    }, { passive: true });
    this.canvas.addEventListener("pointerleave", () => { this.hovered = null; this.mouse.set(0, 0); });

    new ResizeObserver(() => this._resize()).observe(this.canvas);
    new IntersectionObserver(([en]) => (en.isIntersecting ? this.start() : this.stop()), { threshold: 0.02 }).observe(this.canvas);
    this._resize();
  }

  _pick(e) {
    const rc = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects([...this.zones.values()].map((z) => z.mesh), false)[0];
    return hit ? hit.object.userData.zoneId : null;
  }

  _resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.labels.setSize(w, h); this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    const wide = w > 920;
    // fit the 2×2 wall; wide screens keep the top 20% free for the heading
    const wallW = PW * 2 + 2.6, wallH = PH * 2 + 1.8;
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    this.homeZ = Math.max((wallH / 2) / t / (wide ? 0.6 : 0.94), (wallW / 2) / (t * this.camera.aspect) / (wide ? 0.8 : 0.96));
    if (wide) this.camera.setViewOffset(w, h, -w * 0.06, -h * 0.19, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- data
  update(state) {
    state.zones.forEach((z, i) => {
      let e = this.zones.get(z.id);
      const th = themeFor(z.id);
      if (!e) {
        const slot = SLOT[z.id] || [(i % 2 ? 1 : -1) * 4.85, 9.2];
        const uniforms = {
          uMap: { value: null }, uCover: { value: new THREE.Vector2(1, 1) }, uDepth: { value: LOW_POWER ? 0.5 : 0.85 }, uReady: { value: 0 },
          uTime: { value: 0 }, uAccent: { value: new THREE.Color(th.accent) }, uFrame: { value: new THREE.Color(th.accent) },
          uDim: { value: 0 }, uHover: { value: 0 }, uLoad: { value: 0 }, uReveal: { value: 1.3 }, uSize: { value: new THREE.Vector2(PW, PH) },
        };
        const seg = LOW_POWER ? [80, 54] : [128, 86];
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH, seg[0], seg[1]), new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, transparent: true }));
        mesh.userData.zoneId = z.id;
        mesh.position.set(slot[0], slot[1], 0);
        mesh.rotation.y = -slot[0] * 0.018; // gentle curve, like a video wall
        this.wall.add(mesh);
        const url = PHOTO[th.key];
        if (url) this.loader.load(url, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
          uniforms.uMap.value = tex;
          const ia = tex.image.width / tex.image.height, pa = PW / PH;
          uniforms.uCover.value.set(ia > pa ? pa / ia : 1, ia > pa ? 1 : ia / pa);
          window.gsap ? gsap.to(uniforms.uReady, { value: 1, duration: 1.2, ease: "power2.out" }) : (uniforms.uReady.value = 1);
        });
        const el = document.createElement("button");
        el.type = "button"; el.className = "zlabel zlabel--photo"; el.style.setProperty("--c", th.accent);
        el.addEventListener("click", () => this.onSelect(z.id));
        const label = new CSS2DObject(el); label.position.set(-PW / 2 + 0.3, PH / 2 - 0.3, 0.4); label.center.set(0, 0); mesh.add(label);
        e = { mesh, uniforms, el, home: mesh.position.clone(), homeRot: mesh.rotation.y, theme: th };
        this.zones.set(z.id, e);
      }
      const u = util(z);
      e.el.innerHTML = `<span class="zl-id">ZONE ${z.id}</span><b>${z.name}</b><span class="zl-load">${round(z.currentLoad, 1)} / ${z.maxCapacity} kW · ${round(u, 1)}%</span>`;
      e.el.setAttribute("aria-label", `${z.name}: ${round(u, 1)} percent of capacity. Open information centre.`);
      e.uniforms.uFrame.value.set(u > 100 ? 0xff3b5c : u >= 80 ? 0xffd600 : th.accent);
      e.uniforms.uLoad.value = Math.min(1.2, u / 100);
      e.el.classList.toggle("is-hot", u >= 80);
    });
    this._buildCables(state);
  }

  _anchor(a, b) {
    const d = b.clone().sub(a);
    return Math.abs(d.x) > Math.abs(d.y)
      ? new THREE.Vector3(a.x + Math.sign(d.x) * (PW / 2 - 0.2), a.y, 0.05)
      : new THREE.Vector3(a.x, a.y + Math.sign(d.y) * (PH / 2 - 0.2), 0.05);
  }
  _buildCables(state) {
    const edges = uniqueEdges(state);
    const key = JSON.stringify(edges);
    if (key === this._edgeKey) return;
    this._edgeKey = key;
    this.cables.forEach((c) => this.wall.remove(c.mesh, c.dots, c.label));
    this.cables = [];
    const maxCap = Math.max(...edges.map((e) => e.lineCapacity), 1), maxLoss = Math.max(...edges.map((e) => e.transmissionLoss), 1);
    edges.forEach((e) => {
      const A = this.zones.get(e.a), B = this.zones.get(e.b); if (!A || !B) return;
      const p0 = this._anchor(A.home, B.home), p3 = this._anchor(B.home, A.home);
      const mid = p0.clone().lerp(p3, 0.5); mid.z = 1.6 + (e.lineCapacity / maxCap) * 0.8;
      const curve = new THREE.CatmullRomCurve3([p0, p0.clone().lerp(mid, 0.5).setZ(mid.z * 0.8), mid, p3.clone().lerp(mid, 0.5).setZ(mid.z * 0.8), p3]);
      const col = new THREE.Color(0x00c8ff).lerp(new THREE.Color(0xa855f7), e.transmissionLoss / maxLoss);
      const radius = 0.035 + (e.lineCapacity / maxCap) * 0.05;
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, radius, 8, false), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.4), transparent: true, opacity: 0.9 }));
      const count = Math.round(6 + 10 * (e.lineCapacity / maxCap));
      const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(radius * 1.6, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), count);
      const el = document.createElement("div"); el.className = "elabel"; el.textContent = `${e.lineCapacity} kW · ${e.transmissionLoss}% loss`;
      const label = new CSS2DObject(el); label.position.copy(curve.getPoint(0.5)).add(new THREE.Vector3(0, 0, 0.3));
      this.wall.add(mesh, dots, label);
      this.cables.push({ curve, mesh, dots, count, label, speed: 0.06 + (e.lineCapacity / maxCap) * 0.08 });
    });
  }

  // ---------------------------------------------------------------- scroll entrance (0 = flat on its back, far; 1 = upright)
  setIntro(p) {
    this.introP = Math.max(0, Math.min(1, p));
    const e = 1 - Math.pow(1 - this.introP, 3);
    this.zones.forEach((z) => {
      const lag = z.home.y > 0 ? 0.1 : 0;
      z.uniforms.uReveal.value = THREE.MathUtils.clamp((this.introP - lag) / 0.75, 0, 1) * 1.3;
    });
    this.wall.rotation.x = -(1 - e) * 0.8;
    this.wall.position.y = -(1 - e) * 2.5;
    this.introZ = (1 - e) * 9;
  }

  // ---------------------------------------------------------------- focus
  focus(id) {
    const target = this.zones.get(id); if (!target || !window.gsap) return;
    this.focused = id;
    document.getElementById("zones").classList.add("is-focused");
    const wide = this.canvas.clientWidth > 920;
    this.zones.forEach((z, zid) => {
      const sel = zid === id;
      z.el.classList.toggle("is-sel", sel);
      gsap.to(z.mesh.position, sel
        ? { x: wide ? -3.6 : 0, y: wide ? -0.8 : 1.4, z: 4.5, duration: 1.2, ease: "power3.inOut" }
        : { x: z.home.x * 1.4, y: z.home.y * 1.4, z: -7, duration: 1.2, ease: "power3.inOut" });
      gsap.to(z.mesh.rotation, { y: sel ? 0.14 : z.homeRot, duration: 1.2, ease: "power3.inOut" });
      gsap.to(z.uniforms.uDim, { value: sel ? 0 : 1, duration: 0.9 });
      gsap.to(z.uniforms.uDepth, { value: sel ? (LOW_POWER ? 0.7 : 1.3) : 0.5, duration: 1.2 });
    });
    this.cables.forEach((c) => { gsap.to(c.mesh.material, { opacity: 0, duration: 0.4 }); c.dots.visible = false; c.label.visible = false; });
  }
  unfocus() {
    if (!this.focused || !window.gsap) return;
    this.focused = null;
    document.getElementById("zones").classList.remove("is-focused");
    this.zones.forEach((z) => {
      z.el.classList.remove("is-sel");
      gsap.to(z.mesh.position, { x: z.home.x, y: z.home.y, z: 0, duration: 1.1, ease: "power3.inOut" });
      gsap.to(z.mesh.rotation, { y: z.homeRot, duration: 1.1, ease: "power3.inOut" });
      gsap.to(z.uniforms.uDim, { value: 0, duration: 0.8 });
      gsap.to(z.uniforms.uDepth, { value: LOW_POWER ? 0.5 : 0.85, duration: 1 });
    });
    this.cables.forEach((c) => { gsap.to(c.mesh.material, { opacity: 0.9, duration: 0.6, delay: 0.8 }); gsap.delayedCall(0.9, () => { c.dots.visible = true; c.label.visible = true; }); });
  }

  // ---------------------------------------------------------------- loop
  start() { if (this.running) return; if (!this._compiled) { this.renderer.compile(this.scene, this.camera); this._compiled = true; } this.running = true; this.clock.getDelta(); this._loop(); }
  stop() { this.running = false; cancelAnimationFrame(this._raf); }
  _loop() {
    if (!this.running) return;
    this._raf = requestAnimationFrame(() => this._loop());
    const t = this.clock.getElapsedTime(), m = REDUCED ? 0 : 1;
    // the camera drifts with the pointer, so the photo relief shows parallax
    const tx = this.mouse.x * 1.4 * m, ty = this.mouse.y * 0.9 * m;
    this.camera.position.x += (tx - this.camera.position.x) * 0.05;
    this.camera.position.y += (ty - this.camera.position.y) * 0.05;
    this.camera.position.z = (this.homeZ || 20) + this.introZ;
    this.camera.lookAt(0, 0, 0);
    this.zones.forEach((z, id) => {
      z.uniforms.uTime.value = t * m;
      const h = id === this.hovered ? 1 : 0;
      z.uniforms.uHover.value += (h - z.uniforms.uHover.value) * 0.12;
      if (!this.focused) z.mesh.position.z += ((h ? 0.5 : 0) - z.mesh.position.z) * 0.1;
    });
    this.haze.material.uniforms.uTime.value = t;
    this.dust.rotation.y = t * 0.01 * m;
    const mtx = new THREE.Matrix4();
    this.cables.forEach((c) => {
      for (let i = 0; i < c.count; i++) { let k = (t * m * c.speed + i / c.count) % 1; if (i % 2) k = 1 - k; mtx.setPosition(c.curve.getPoint(k)); c.dots.setMatrixAt(i, mtx); }
      c.dots.instanceMatrix.needsUpdate = true;
    });
    this.composer ? this.composer.render() : this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }
}
