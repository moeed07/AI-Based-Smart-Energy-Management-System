// =====================================================================
// network3d.js — Operation 07: an interactive 3D view of the weighted
// graph (adjacency list from Loadoptimizer). Click a line to inspect it.
// Created on demand and disposed when the operation closes.
// =====================================================================
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { uniqueEdges, themeFor, util, round } from "./api.js";

const LAYOUT = { 101: [-4, 2.6], 102: [4, 2.6], 103: [-4, -2.6], 104: [4, -2.6] };

export function createNetwork(host, state, onPick) {
  host.innerHTML = "";
  const w = host.clientWidth, h = host.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  renderer.setSize(w, h);
  host.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer(); labels.setSize(w, h);
  Object.assign(labels.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none" });
  host.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
  camera.position.set(0, 10, 8.5);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, enableZoom: false, enablePan: false, autoRotate: true, autoRotateSpeed: 0.6 });
  scene.add(new THREE.AmbientLight(0x6688ff, 0.6));
  const pl = new THREE.PointLight(0xa855f7, 40, 30); pl.position.set(0, 6, 0); scene.add(pl);

  const ids = state.zones.map((z) => z.id);
  const nodePos = new Map();
  state.zones.forEach((z, i) => {
    const [x, zz] = LAYOUT[z.id] || [Math.cos(i) * 5, Math.sin(i) * 5];
    const p = new THREE.Vector3(x, 0, zz); nodePos.set(z.id, p);
    const th = themeFor(z.id), u = util(z);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 + Math.min(u, 120) / 600, 2), new THREE.MeshStandardMaterial({ color: 0x0a1930, emissive: th.accent, emissiveIntensity: 0.5 + Math.min(u, 120) / 90, roughness: 0.3, metalness: 0.6, flatShading: true }));
    core.position.copy(p); scene.add(core);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 16), new THREE.MeshBasicMaterial({ color: th.accent, wireframe: true, transparent: true, opacity: 0.18 }));
    shell.position.copy(p); scene.add(shell); core.userData.shell = shell;
    const d = document.createElement("div"); d.className = "zlabel"; d.style.setProperty("--c", th.accent); d.style.pointerEvents = "none";
    d.innerHTML = `<b>${z.name}</b><span>${round(z.currentLoad)} / ${z.maxCapacity} kW</span>`;
    const lab = new CSS2DObject(d); lab.position.set(0, 1.3, 0); core.add(lab);
  });

  const edges = uniqueEdges(state).filter((e) => ids.includes(e.a) && ids.includes(e.b));
  const maxCap = Math.max(...edges.map((e) => e.lineCapacity), 1);
  const maxLoss = Math.max(...edges.map((e) => e.transmissionLoss), 1);
  const tubes = [], flows = [];
  edges.forEach((e) => {
    const a = nodePos.get(e.a), b = nodePos.get(e.b);
    const mid = a.clone().lerp(b, 0.5).setY(1.2);
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const color = new THREE.Color(0x00c8ff).lerp(new THREE.Color(0xa855f7), e.transmissionLoss / maxLoss);
    const r = 0.04 + (e.lineCapacity / maxCap) * 0.07;
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r, 8), new THREE.MeshStandardMaterial({ color: 0, emissive: color, emissiveIntensity: 2.4 - (e.transmissionLoss / maxLoss) * 1.2 }));
    tube.userData.edge = e; scene.add(tube); tubes.push(tube);
    const hit = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.3, 6), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.edge = e; hit.userData.tube = tube; scene.add(hit); tubes.push(hit);
    const n = Math.round(4 + 8 * (e.lineCapacity / maxCap));
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(r * 1.8, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    scene.add(dots); flows.push({ curve, dots, n, speed: 0.08 + 0.1 * (e.lineCapacity / maxCap) });
    const d = document.createElement("div"); d.className = "elabel"; d.textContent = `${e.lineCapacity} kW · ${e.transmissionLoss}%`;
    const lab = new CSS2DObject(d); lab.position.copy(curve.getPoint(0.5)).setY(1.1); scene.add(lab);
  });

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let selected = null;
  renderer.domElement.addEventListener("click", (ev) => {
    const rc = renderer.domElement.getBoundingClientRect();
    ptr.set(((ev.clientX - rc.left) / rc.width) * 2 - 1, -((ev.clientY - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(tubes)[0];
    if (hit) select(hit.object.userData.edge);
  });
  function select(e) {
    selected = e;
    tubes.forEach((t) => { if (t.material.visible !== false && t.userData.edge) t.material.emissiveIntensity = t.userData.edge === e ? 5 : 0.6; });
    onPick && onPick(e);
  }

  let raf, running = true;
  const clock = new THREE.Clock(), m = new THREE.Matrix4();
  (function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const t = clock.getElapsedTime();
    controls.update();
    flows.forEach((f) => { for (let i = 0; i < f.n; i++) { let k = (t * f.speed + i / f.n) % 1; if (i % 2) k = 1 - k; m.setPosition(f.curve.getPoint(k)); f.dots.setMatrixAt(i, m); } f.dots.instanceMatrix.needsUpdate = true; });
    renderer.render(scene, camera); labels.render(scene, camera);
  })();
  const ro = new ResizeObserver(() => { const W = host.clientWidth, H = host.clientHeight; if (!W) return; renderer.setSize(W, H); labels.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); });
  ro.observe(host);

  return {
    select: (a, b) => { const e = edges.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)); e && select(e); },
    dispose() {
      running = false; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
      renderer.dispose(); host.innerHTML = "";
    },
  };
}
