// =====================================================================
// zone-viewer.js — tap a zone and its district opens as a full 3D model:
// drag to rotate, scroll / pinch to zoom, right-drag to pan. Built from the
// procedural districts in zones.js (refinery, neon city, residential,
// campus). The model's glow follows the zone's live load from C++.
// One renderer is reused; models are built on demand and disposed on close.
// =====================================================================
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { buildZone } from "./zones.js";
import { themeFor, util, round } from "./api.js";
import { LOW_POWER, DPR } from "./scenes.js";

const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

export class ZoneViewer {
  constructor(host) {
    this.host = host;
    this.canvas = host.querySelector("canvas");
    this.title = host.querySelector("[data-zv-title]");
    this.sub = host.querySelector("[data-zv-sub]");
    this.load = host.querySelector("[data-zv-load]");
    this.ready = false;
  }

  _init() {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" }));
    r.setPixelRatio(LOW_POWER ? 1 : DPR);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    r.shadowMap.enabled = !LOW_POWER; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x07040f);
    s.fog = new THREE.FogExp2(0x07040f, 0.025);
    s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.35;
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    this.camera.position.set(11, 9, 13);
    const c = (this.controls = new OrbitControls(this.camera, this.canvas));
    Object.assign(c, { enableDamping: true, dampingFactor: 0.07, enableZoom: true, zoomSpeed: 0.9, enablePan: true, minDistance: 5, maxDistance: 34, maxPolarAngle: 1.45, autoRotate: !REDUCED, autoRotateSpeed: 0.8 });
    c.target.set(0, 1, 0);
    c.addEventListener("start", () => (c.autoRotate = false));

    s.add(new THREE.HemisphereLight(0x8b7bff, 0x08050f, 0.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(8, 14, 6); key.castShadow = !LOW_POWER;
    key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); s.add(key);
    this.rim = new THREE.PointLight(0xa855f7, 60, 30); this.rim.position.set(-8, 5, -6); s.add(this.rim);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshPhysicalMaterial({ color: 0x0a0716, roughness: 0.2, metalness: 0.6, clearcoat: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.72; floor.receiveShadow = true; s.add(floor);
    const grid = new THREE.GridHelper(60, 60, 0x4c1d95, 0x1e1b4b); grid.position.y = -0.7; grid.material.transparent = true; grid.material.opacity = 0.4; s.add(grid);
    this.halo = new THREE.Mesh(new THREE.RingGeometry(6.4, 6.55, 96), new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = -0.69; s.add(this.halo);
    const n = LOW_POWER ? 200 : 600, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 30, Math.random() * 12, (Math.random() - 0.5) * 30], i * 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.motes = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xd8c4ff, size: 0.05, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.add(this.motes);

    if (!LOW_POWER) {
      this.composer = new EffectComposer(r);
      this.composer.addPass(new RenderPass(s, this.camera));
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.5, 0.6));
      this.composer.addPass(new OutputPass());
    }
    this.clock = new THREE.Clock();
    new ResizeObserver(() => this._resize()).observe(this.host);
    this.ready = true;
  }

  _resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    this.renderer.setSize(w, h, false); this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    // keep the model left of the information panel on wide screens
    if (w > 920) this.camera.setViewOffset(w, h, w * 0.16, 0, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  open(zone) {
    if (!this.ready) this._init();
    const th = themeFor(zone.id);
    if (this.model) this._dispose();
    this.model = buildZone(th.key, th.accent);
    this.model.traverse((o) => { if (o.isMesh) { o.castShadow = !LOW_POWER; o.receiveShadow = true; } });
    this.scene.add(this.model);
    this.rim.color.set(th.accent);
    this.update(zone);
    this.host.style.setProperty("--c", th.accent);
    this.title.textContent = zone.name;
    this.sub.textContent = `ZONE ${zone.id} · 3D MODEL`;
    this.host.classList.add("is-open");
    this._resize();
    // fly in from a high orbit
    this.camera.position.set(18, 16, 22); this.controls.target.set(0, 1, 0); this.controls.autoRotate = !REDUCED;
    if (window.gsap) gsap.to(this.camera.position, { x: 10, y: 7.5, z: 12, duration: 1.6, ease: "power3.out" });
    this.running = true; this._loop();
  }

  update(zone) {
    if (!this.model) return;
    const u = util(zone);
    const hot = u >= 80;
    this.halo.material.color.set(u > 100 ? 0xff3b5c : hot ? 0xffd600 : themeFor(zone.id).accent);
    if (this.load) this.load.textContent = `${round(zone.currentLoad, 1)} / ${zone.maxCapacity} kW · ${round(u, 1)}%`;
    if (this.model.userData.keyLight) this.model.userData.keyLight.intensity = 8 + (u / 100) * 16;
  }

  close() {
    this.host.classList.remove("is-open");
    setTimeout(() => { if (!this.host.classList.contains("is-open")) { this.running = false; this._dispose(); } }, 650);
  }

  _dispose() {
    if (!this.model) return;
    this.scene.remove(this.model);
    this.model.traverse((o) => { o.geometry?.dispose?.(); if (o.material && !Array.isArray(o.material)) o.material.dispose?.(); });
    this.model = null;
  }

  _loop() {
    if (!this.running) return;
    requestAnimationFrame(() => this._loop());
    const t = this.clock.getElapsedTime();
    this.controls.update();
    this.model?.userData.animate?.(t);
    this.motes.rotation.y = t * 0.02;
    this.halo.material.opacity = 0.5 + Math.sin(t * 2) * 0.2;
    this.composer ? this.composer.render() : this.renderer.render(this.scene, this.camera);
  }
}
