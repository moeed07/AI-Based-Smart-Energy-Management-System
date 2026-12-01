// =====================================================================
// zones.js — procedural miniature districts, one per grid zone.
// Isometric "diorama" style: a thick slab with a neon outline, detailed
// buildings with lit windows and glowing edge lines, moving traffic,
// smoke and flare. Built from primitives at runtime (no downloads).
// =====================================================================
import * as THREE from "three";

const LOW = matchMedia("(max-width: 920px)").matches;
const HALF = 4.3; // half the slab width (cables attach just outside it)

// ------------------------------------------------------------------ caches
const geoCache = new Map();
const g = (key, make) => (geoCache.has(key) ? geoCache.get(key) : (geoCache.set(key, make()), geoCache.get(key)));
const texCache = new Map();
function windowTexture(color, cols = 6, rows = 14, lit = 0.6, seed = 1) {
  const key = `${color}-${cols}-${rows}-${lit}-${seed}`;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement("canvas"); c.width = cols * 16; c.height = Math.max(1, rows) * 16;
  const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
  let s = seed * 9301 + 17; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) if (rnd() < lit) {
    x.globalAlpha = 0.35 + rnd() * 0.65; x.fillStyle = rnd() < 0.1 ? "#ffffff" : color; x.fillRect(k * 16 + 3, r * 16 + 4, 10, 8);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set(key, t); return t;
}
const hex = (c) => "#" + new THREE.Color(c).getHexString();

const M = {
  body: (c = 0x0d1628, r = 0.5, m = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }),
  glow: (c, i = 2) => new THREE.MeshStandardMaterial({ color: 0, emissive: new THREE.Color(c), emissiveIntensity: i }),
  basic: (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o }),
  line: (c, o = 0.9) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o }),
  windows: (c, cols, rows, lit, seed, base = 0x0b1426) => new THREE.MeshStandardMaterial({ color: base, roughness: 0.35, metalness: 0.7, emissive: new THREE.Color(c), emissiveIntensity: 1.5, emissiveMap: windowTexture(hex(c), cols, rows, lit, seed) }),
  glass: (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.45, emissive: new THREE.Color(c), emissiveIntensity: 0.4 }),
};

function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !LOW; m.receiveShadow = !LOW;
  parent && parent.add(m); return m;
}
/** Box standing on y=0 (or on `y`), optionally outlined with neon edges. */
function block(parent, w, h, d, mat, x, z, { y = 0, edge = null, edgeOpacity = 0.8 } = {}) {
  const m = mesh(g(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), mat, x, y + h / 2, z, parent);
  if (edge != null && !LOW) {
    const e = new THREE.LineSegments(g(`e${w},${h},${d}`, () => new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d))), M.line(edge, edgeOpacity));
    e.position.copy(m.position); parent.add(e);
  }
  return m;
}
function cyl(parent, rt, rb, h, mat, x, z, { y = 0, seg = 20 } = {}) {
  return mesh(g(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), mat, x, y + h / 2, z, parent);
}
function ring(parent, r, tube, mat, x, y, z) {
  const m = mesh(g(`t${r},${tube}`, () => new THREE.TorusGeometry(r, tube, 6, 28)), mat, x, y, z, parent); m.rotation.x = Math.PI / 2; return m;
}

/** The diorama slab every district stands on. */
function slab(accent) {
  const grp = new THREE.Group();
  const top = M.body(0x070f1e, 0.85, 0.3);
  const side = M.body(0x0b1628, 0.4, 0.85);
  const base = mesh(new THREE.BoxGeometry(HALF * 2, 0.7, HALF * 2), [side, side, top, side, side, side], 0, -0.35, 0, grp);
  base.receiveShadow = true;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(HALF * 2, 0.7, HALF * 2)), M.line(accent, 1));
  edges.position.y = -0.35; grp.add(edges);
  // inset glowing rim on the top surface
  const rimShape = new THREE.Shape(); rimShape.moveTo(-HALF, -HALF); rimShape.lineTo(HALF, -HALF); rimShape.lineTo(HALF, HALF); rimShape.lineTo(-HALF, HALF); rimShape.lineTo(-HALF, -HALF);
  const h2 = HALF - 0.12; const hole = new THREE.Path(); hole.moveTo(-h2, -h2); hole.lineTo(-h2, h2); hole.lineTo(h2, h2); hole.lineTo(h2, -h2); hole.lineTo(-h2, -h2); rimShape.holes.push(hole);
  const rim = new THREE.Mesh(new THREE.ShapeGeometry(rimShape), new THREE.MeshStandardMaterial({ color: 0, emissive: new THREE.Color(accent), emissiveIntensity: 1.6 }));
  rim.rotation.x = -Math.PI / 2; rim.position.y = 0.012; grp.add(rim);
  // side light bars + corner beacons
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(g("sidebar", () => new THREE.BoxGeometry(HALF * 1.2, 0.05, 0.02)), M.basic(accent, 0.7));
    const a = (i * Math.PI) / 2; bar.position.set(Math.sin(a) * (HALF + 0.011), -0.45, Math.cos(a) * (HALF + 0.011)); bar.rotation.y = a; grp.add(bar);
    const b = new THREE.Mesh(g("beacon", () => new THREE.BoxGeometry(0.18, 0.18, 0.18)), M.glow(accent, 3));
    b.position.set((i & 1 ? 1 : -1) * HALF, 0.09, (i & 2 ? 1 : -1) * HALF); grp.add(b);
  }
  const under = new THREE.Mesh(g("under", () => new THREE.PlaneGeometry(HALF * 3, HALF * 3)), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.12, depthWrite: false }));
  under.rotation.x = -Math.PI / 2; under.position.y = -0.69; grp.add(under);
  grp.userData.rim = rim;
  return grp;
}

function streetGrid(parent, lines, color, w = 0.32) {
  const asphalt = M.body(0x03070f, 0.95, 0.1);
  const paint = M.basic(color, 0.55);
  lines.forEach(([x1, z1, x2, z2]) => {
    const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(z2 - z1, x2 - x1);
    const r = mesh(new THREE.PlaneGeometry(len, w), asphalt, (x1 + x2) / 2, 0.015, (z1 + z2) / 2, parent);
    r.rotation.order = "YXZ"; r.rotation.y = -ang; r.rotation.x = -Math.PI / 2;
    const l = mesh(new THREE.PlaneGeometry(len, 0.025), paint, (x1 + x2) / 2, 0.02, (z1 + z2) / 2, parent);
    l.rotation.order = "YXZ"; l.rotation.y = -ang; l.rotation.x = -Math.PI / 2;
  });
}

/** Instanced car lights that drive along straight street segments. */
function traffic(parent, lanes, count, colors) {
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.05, 0.07), new THREE.MeshBasicMaterial({ color: 0xffffff }), count);
  const col = new THREE.Color(); const cars = [];
  for (let i = 0; i < count; i++) {
    cars.push({ lane: lanes[i % lanes.length], k: Math.random(), v: 0.06 + Math.random() * 0.08, dir: i % 2 ? 1 : -1, off: (i % 2 ? 1 : -1) * 0.07 });
    inst.setColorAt(i, col.set(colors[i % colors.length]));
  }
  parent.add(inst);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return (dt) => {
    cars.forEach((c, i) => {
      c.k = (c.k + c.v * dt * c.dir + 1) % 1;
      const [x1, z1, x2, z2] = c.lane; const ang = Math.atan2(z2 - z1, x2 - x1);
      p.set(x1 + (x2 - x1) * c.k - Math.sin(ang) * c.off, 0.06, z1 + (z2 - z1) * c.k + Math.cos(ang) * c.off);
      q.setFromAxisAngle(up, -ang); m.compose(p, q, s); inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
  };
}

function tree(parent, x, z, s = 1, leaf = 0x1f7a55) {
  mesh(g("trunk", () => new THREE.CylinderGeometry(0.03, 0.04, 0.24, 5)), M.body(0x2b2018, 0.9, 0), x, 0.12 * s, z, parent).scale.setScalar(s);
  const c = mesh(g("crown", () => new THREE.IcosahedronGeometry(0.22, 0)), new THREE.MeshStandardMaterial({ color: leaf, roughness: 0.8, flatShading: true, emissive: new THREE.Color(leaf), emissiveIntensity: 0.18 }), x, 0.4 * s, z, parent);
  c.scale.setScalar(s);
}
function lamp(parent, x, z, color, h = 0.55) {
  mesh(g(`pole${h}`, () => new THREE.CylinderGeometry(0.012, 0.016, h, 5)), M.body(0x1b2a40), x, h / 2, z, parent);
  mesh(g("bulb", () => new THREE.SphereGeometry(0.04, 8, 8)), M.glow(color, 4), x, h, z, parent);
}
function pipe(parent, points, radius, mat) {
  const path = new THREE.CurvePath();
  for (let i = 0; i < points.length - 1; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...points[i]), new THREE.Vector3(...points[i + 1])));
  mesh(new THREE.TubeGeometry(path, points.length * 8, radius, 8, false), mat, 0, 0, 0, parent);
  points.slice(1, -1).forEach((p) => mesh(g(`fl${radius}`, () => new THREE.SphereGeometry(radius * 1.5, 10, 8)), mat, p[0], p[1], p[2], parent));
}
const prism = (w, h, d) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); };

// ================================================================== INDUSTRIAL — refinery
function industrial(accent) {
  const root = slab(accent);
  const steel = M.body(0x2a3346, 0.35, 0.9), dark = M.body(0x111826, 0.55, 0.7);
  const amber = 0xffa21a, yellow = 0xffd600, orange = 0xff7a00;
  const amberGlow = M.glow(amber, 2.4);

  [[-1.8, -1.6, 3.4, 2.6], [1.9, 1.5, 3.2, 2.8]].forEach(([x, z, w, d]) => {
    const pad = mesh(new THREE.PlaneGeometry(w, d), M.body(0x0c1524, 0.9, 0.2), x, 0.02, z, root); pad.rotation.x = -Math.PI / 2;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, d)), M.line(yellow, 0.7)); e.rotation.x = -Math.PI / 2; e.position.set(x, 0.03, z); root.add(e);
  });

  // storage tanks with domes and glowing bands
  [[-2.6, -2.4, 0.62, 1.1], [-1.2, -2.4, 0.62, 1.1], [-2.6, -0.9, 0.55, 0.9], [-1.2, -0.9, 0.55, 0.9]].forEach(([x, z, r, h]) => {
    cyl(root, r, r, h, steel, x, z, { seg: 28 });
    const dome = mesh(g(`dome${r}`, () => new THREE.SphereGeometry(r, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2)), steel, x, h, z, root); dome.scale.y = 0.35;
    ring(root, r + 0.01, 0.018, amberGlow, x, h * 0.35, z);
    ring(root, r + 0.01, 0.018, amberGlow, x, h * 0.8, z);
    mesh(g(`stair${h}`, () => new THREE.BoxGeometry(0.06, h, 0.02)), M.glow(yellow, 1.2), x + r, h / 2, z, root);
  });

  // distillation columns with platforms
  [[1.0, -2.2, 3.4], [1.7, -2.6, 2.7], [2.6, -2.1, 3.0]].forEach(([x, z, h], i) => {
    cyl(root, 0.2, 0.24, h, steel, x, z, { seg: 18 });
    for (let k = 1; k < 5; k++) {
      const y = (h / 5) * k;
      cyl(root, 0.36, 0.36, 0.03, dark, x, z, { y, seg: 16 });
      ring(root, 0.36, 0.012, M.glow(k % 2 ? amber : yellow, 2.5), x, y + 0.03, z);
    }
    mesh(g("cap", () => new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), steel, x, h, z, root);
    if (i === 0) lamp(root, x + 0.3, z, 0xff3b1f, h + 0.2);
  });

  // pipe rack + pipe bundle
  for (let x = -0.4; x <= 0.81; x += 0.4) {
    block(root, 0.05, 0.9, 0.05, dark, x, -1.7); block(root, 0.05, 0.9, 0.05, dark, x, -1.3);
    block(root, 0.05, 0.04, 0.45, dark, x, -1.5, { y: 0.9 });
  }
  const pipeM = M.body(0x5a6478, 0.3, 0.95);
  const hotPipe = new THREE.MeshStandardMaterial({ color: 0x3b2410, metalness: 0.8, roughness: 0.3, emissive: new THREE.Color(orange), emissiveIntensity: 0.9 });
  pipe(root, [[-0.7, 0.98, -1.6], [0.9, 0.98, -1.6], [0.9, 0.98, -2.2]], 0.045, pipeM);
  pipe(root, [[-0.7, 0.98, -1.45], [1.7, 0.98, -1.45], [1.7, 0.98, -2.4]], 0.04, hotPipe);
  pipe(root, [[-0.7, 0.98, -1.3], [2.6, 0.98, -1.3], [2.6, 0.98, -1.9]], 0.035, pipeM);
  pipe(root, [[-1.2, 0.5, -1.5], [-0.7, 0.98, -1.5]], 0.04, pipeM);
  pipe(root, [[-2.6, 0.4, -1.6], [-1.9, 0.4, -1.6], [-1.9, 0.9, -1.6]], 0.035, hotPipe);

  // factory hall with saw-tooth roof
  block(root, 2.6, 0.9, 1.5, M.windows(amber, 12, 4, 0.55, 4, 0x141b2a), 1.9, 1.5, { edge: yellow, edgeOpacity: 0.5 });
  for (let i = 0; i < 5; i++) {
    const t = mesh(g("tooth", () => new THREE.BoxGeometry(0.5, 0.28, 1.46)), steel, 0.8 + i * 0.52, 1.02, 1.5, root); t.rotation.z = 0.45;
    const sky = mesh(g("sky", () => new THREE.BoxGeometry(0.02, 0.22, 1.3)), M.glow(yellow, 1.4), 0.98 + i * 0.52, 1.02, 1.5, root); sky.rotation.z = 0.45;
  }

  // cooling tower (lathe hyperboloid) with steam
  const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(0.72 - Math.sin(t * Math.PI) * 0.26 + t * 0.04, t * 2.0)); }
  mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshStandardMaterial({ color: 0x1d2738, roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide }), -1.9, 0, 1.7, root);
  const towerGlow = ring(root, 0.76, 0.03, M.glow(yellow, 3), -1.9, 2.0, 1.7);

  // flare stack with a living flame
  cyl(root, 0.07, 0.11, 2.8, dark, -0.4, 2.9, { seg: 10 });
  const flame = mesh(new THREE.ConeGeometry(0.13, 0.55, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), -0.4, 3.08, 2.9, root);
  const flameCore = mesh(new THREE.ConeGeometry(0.06, 0.3, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), -0.4, 2.98, 2.9, root);
  const flameLight = new THREE.PointLight(0xff8a00, 8, 5, 1.8); flameLight.position.set(-0.4, 3.2, 2.9); root.add(flameLight);

  const smoke = [];
  [[-1.9, 1.7, 2.0], [1.0, -2.2, 3.5]].forEach(([x, z, h]) => {
    for (let i = 0; i < (LOW ? 3 : 6); i++) {
      const p = mesh(g("puff", () => new THREE.SphereGeometry(0.18, 8, 6)), new THREE.MeshBasicMaterial({ color: 0x8090a8, transparent: true, opacity: 0.2, depthWrite: false }), x, h, z, root);
      p.castShadow = false; p.userData = { x, z, base: h, phase: i / 6 }; smoke.push(p);
    }
  });

  // transmission pylon on the edge
  const legM = M.body(0x7c8aa3, 0.35, 0.9);
  const py = new THREE.Group(); py.position.set(3.4, 0, -0.2); root.add(py);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dz]) => { const l = mesh(g("leg", () => new THREE.CylinderGeometry(0.015, 0.03, 2.6, 4)), legM, dx * 0.12, 1.3, dz * 0.12, py); l.rotation.z = -dx * 0.08; l.rotation.x = dz * 0.08; });
  [1.9, 2.35].forEach((y, i) => block(py, 1.0 - i * 0.3, 0.035, 0.035, legM, 0, 0, { y }));
  [-0.5, 0.5, -0.35, 0.35].forEach((x, i) => mesh(g("ins", () => new THREE.SphereGeometry(0.04, 8, 8)), M.glow(0x00c8ff, 3), x, i < 2 ? 1.86 : 2.31, 0, py));

  [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6], [0, 0.3], [-3.6, 0.3]].forEach(([x, z]) => lamp(root, x, z, amber, 0.7));
  const light = new THREE.PointLight(amber, 14, 9, 1.6); light.position.set(0, 2.4, -0.5); root.add(light);

  root.userData.animate = (t) => {
    smoke.forEach((p) => {
      const k = (t * 0.22 + p.userData.phase) % 1;
      p.position.set(p.userData.x + k * 0.5, p.userData.base + k * 1.5, p.userData.z - k * 0.3);
      p.scale.setScalar(0.6 + k * 2.4); p.material.opacity = 0.28 * (1 - k);
    });
    const f = 0.85 + Math.sin(t * 17) * 0.08 + Math.sin(t * 7.3) * 0.07;
    flame.scale.set(f, 1 + (1 - f) * 2, f); flameCore.scale.set(1, f, 1); flameLight.intensity = 6 + f * 4;
    towerGlow.material.emissiveIntensity = 2.2 + Math.sin(t * 2.6) * 0.8;
  };
  root.userData.keyLight = light;
  return root;
}

// ================================================================== COMMERCIAL — dense neon city
function commercial(accent) {
  const root = slab(accent);
  const purple = 0xa855f7, blue = 0x00c8ff, violet = 0x7928ca, pink = 0xff5bd6;
  const streetsX = [-1.3, 1.5], streetsZ = [-1.1, 1.6];
  const lines = [...streetsX.map((x) => [x, -HALF + 0.1, x, HALF - 0.1]), ...streetsZ.map((z) => [-HALF + 0.1, z, HALF - 0.1, z])];
  streetGrid(root, lines, purple, 0.42);
  const blinkers = [], signs = [];
  const xs = [-3.6, -2.75, -2.0, -0.6, 0.2, 2.25, 3.0, 3.75], zs = [-3.6, -2.75, -1.95, -0.4, 0.4, 2.35, 3.05, 3.75];
  let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  let i = 0;
  xs.forEach((x) => zs.forEach((z) => {
    if (Math.abs(x - 0.45) < 0.6 && Math.abs(z - 0.65) < 0.6) return; // plaza for the spire
    const centre = 1 - Math.min(1, Math.hypot(x, z) / 5.5);
    const h = 0.7 + rnd() * 1.8 + centre * 3.4;
    const w = 0.42 + rnd() * 0.2;
    const c = [purple, blue, violet, purple][i % 4];
    block(root, w, h, w, M.windows(c, 4, Math.max(2, Math.round(h * 6)), 0.5 + rnd() * 0.3, 50 + i, 0x0b1230), x, z, { edge: c, edgeOpacity: 0.85 });
    if (h > 3.2) {
      block(root, w * 0.62, 0.4, w * 0.62, M.body(0x141c38), x, z, { y: h, edge: c });
      cyl(root, 0.012, 0.018, 0.8, M.body(0x8899bb, 0.3, 0.9), x, z, { y: h + 0.4, seg: 6 });
      blinkers.push(mesh(g("tip", () => new THREE.SphereGeometry(0.045, 8, 8)), M.glow(0xff3b5c, 4), x, h + 1.22, z, root));
    } else if (rnd() < 0.5) {
      signs.push(mesh(g("sign", () => new THREE.BoxGeometry(0.36, 0.14, 0.02)), M.glow(rnd() < 0.5 ? pink : blue, 2.6), x, h + 0.13, z + w / 2, root));
    }
    i++;
  }));
  // hero tower: a twisted spire on the plaza
  const spire = new THREE.Group(); spire.position.set(0.45, 0, 0.65); root.add(spire);
  for (let k = 0; k < 14; k++) {
    const fl = mesh(g("floor", () => new THREE.BoxGeometry(0.55, 0.36, 0.55)), k % 2 ? M.glass(purple) : M.windows(blue, 4, 2, 0.8, 90 + k, 0x0b1230), 0, 0.18 + k * 0.38, 0, spire);
    fl.rotation.y = k * 0.09;
  }
  const crown = mesh(new THREE.ConeGeometry(0.3, 1.1, 4), M.glow(purple, 2), 0, 5.9, 0, spire); crown.rotation.y = Math.PI / 4;
  // holographic billboard
  const holo = mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshBasicMaterial({ color: blue, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }), -2.4, 3.2, 1.6, root);
  holo.rotation.y = 0.6; holo.castShadow = false;
  const holoEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1.2, 0.6)), M.line(blue, 1)); holoEdge.position.copy(holo.position); holoEdge.rotation.copy(holo.rotation); root.add(holoEdge);
  const drive = traffic(root, lines, LOW ? 18 : 40, [0xffffff, 0xff3b5c, 0xffd600, 0x00f0ff]);
  for (const x of streetsX) for (const z of streetsZ) lamp(root, x + 0.28, z + 0.28, purple, 0.45);
  const light = new THREE.PointLight(purple, 18, 10, 1.6); light.position.set(0, 3.5, 0); root.add(light);
  let last = 0;
  root.userData.animate = (t) => {
    const dt = Math.min(0.05, Math.max(0, t - last)); last = t;
    drive(dt);
    blinkers.forEach((b, k) => (b.material.emissiveIntensity = Math.sin(t * 4 + k * 2) > 0.3 ? 5 : 0.3));
    signs.forEach((s, k) => (s.material.emissiveIntensity = Math.sin(t * 9 + k) > -0.85 ? 2.6 : 0.2));
    holo.material.opacity = 0.25 + Math.sin(t * 3) * 0.1;
  };
  root.userData.keyLight = light;
  return root;
}

// ================================================================== RESIDENTIAL
function residential(accent) {
  const root = slab(accent);
  const cyan = 0x00f0ff, blue = 0x00c8ff, purple = 0xa855f7, warm = 0xffd9a0;
  const lines = [[-HALF + 0.1, -0.2, HALF - 0.1, -0.2], [-HALF + 0.1, 1.9, HALF - 0.1, 1.9], [0.6, -HALF + 0.1, 0.6, HALF - 0.1]];
  streetGrid(root, lines, blue, 0.34);
  [[-2.8, -2.6, 0.95, 3.0, 1], [-1.4, -2.9, 0.8, 2.3, 2], [1.7, -2.6, 1.05, 3.4, 3], [3.2, -2.9, 0.75, 2.0, 4]].forEach(([x, z, w, h, s]) => {
    block(root, w, h, w, M.windows(s % 2 ? cyan : purple, 5, Math.round(h * 5), 0.55, s, 0x0c1830), x, z, { edge: s % 2 ? cyan : purple, edgeOpacity: 0.6 });
    for (let k = 1; k < h / 0.45; k++) block(root, w * 1.08, 0.025, w * 1.08, M.body(0x233654, 0.4, 0.7), x, z, { y: k * 0.45 });
    block(root, w * 1.04, 0.05, w * 1.04, M.glow(blue, 2), x, z, { y: h });
  });
  for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) {
    const p = mesh(g("solar", () => new THREE.BoxGeometry(0.28, 0.02, 0.4)), new THREE.MeshStandardMaterial({ color: 0x0a2a5e, metalness: 0.9, roughness: 0.2, emissive: 0x0b3a8a, emissiveIntensity: 0.6 }), 1.35 + a * 0.32, 3.5, -2.75 + b * 0.42, root);
    p.rotation.x = -0.35;
  }
  const roofM = new THREE.MeshStandardMaterial({ color: 0x1b2d4a, roughness: 0.55, metalness: 0.35 });
  const rows = [[0.55, [-3.6, -2.8, -2.0, -1.2, -0.3]], [1.25, [-3.6, -2.8, -2.0, -1.2, -0.3]], [0.55, [1.3, 2.1, 2.9, 3.7]], [1.25, [1.3, 2.1, 2.9, 3.7]], [2.65, [-3.4, -2.4, -1.4, -0.4, 1.4, 2.4, 3.4]], [3.5, [-3.4, -2.4, -1.4, -0.4, 1.4, 2.4, 3.4]]];
  let i = 0;
  rows.forEach(([z, xs]) => xs.forEach((x) => {
    const w = 0.58, d = 0.46, h = 0.38;
    block(root, w, h, d, M.windows(i % 3 ? warm : cyan, 3, 2, 0.7, 10 + i, 0x13223b), x, z, { edge: i % 4 ? null : cyan, edgeOpacity: 0.5 });
    mesh(g("roof", () => prism(0.66, 0.24, 0.5)), roofM, x, h, z - 0.25, root);
    if (i % 3 === 0) tree(root, x + 0.36, z + 0.18, 0.8, 0x1f6f8a);
    i++;
  }));
  const park = mesh(new THREE.PlaneGeometry(1.3, 0.9), new THREE.MeshStandardMaterial({ color: 0x0f3a35, emissive: 0x0a3a30, emissiveIntensity: 0.3 }), -0.2, 0.025, -1.3, root); park.rotation.x = -Math.PI / 2;
  [[-0.6, -1.5], [0.2, -1.1], [-0.3, -1.0]].forEach(([x, z]) => tree(root, x, z, 1, 0x2bb07a));
  for (let k = -3; k <= 3; k++) lamp(root, k * 1.1 + 0.2, 0.05, k % 2 ? cyan : blue);
  for (let k = -3; k <= 3; k++) lamp(root, k * 1.1 + 0.4, 2.15, blue);
  const drive = traffic(root, lines, LOW ? 8 : 16, [0xffffff, 0xff3b5c, 0xffe7a8]);
  const light = new THREE.PointLight(cyan, 11, 9, 1.6); light.position.set(0, 2.6, 0.6); root.add(light);
  const wins = []; root.traverse((o) => o.material?.emissiveMap && wins.push(o.material));
  let last = 0;
  root.userData.animate = (t) => { const dt = Math.min(0.05, Math.max(0, t - last)); last = t; drive(dt); wins.forEach((m, k) => (m.emissiveIntensity = 1.3 + Math.sin(t * 0.7 + k) * 0.25)); };
  root.userData.keyLight = light;
  return root;
}

// ================================================================== UNIVERSITY
function university(accent) {
  const root = slab(accent);
  const cyan = 0x00f0ff, violet = 0x7928ca, green = 0x3ddc97;
  const lawn = mesh(new THREE.PlaneGeometry(3.0, 2.2), new THREE.MeshStandardMaterial({ color: 0x0f3d2c, roughness: 0.9, emissive: new THREE.Color(green), emissiveIntensity: 0.1 }), 0, 0.025, 0.4, root); lawn.rotation.x = -Math.PI / 2;
  streetGrid(root, [[-1.5, 0.4, 1.5, 0.4], [0, -0.7, 0, 1.5], [-HALF + 0.1, 2.2, HALF - 0.1, 2.2], [-HALF + 0.1, -1.2, HALF - 0.1, -1.2]], green, 0.16);
  block(root, 2.6, 1.0, 1.0, M.windows(cyan, 14, 3, 0.65, 21, 0x15233c), 0, -2.3, { edge: cyan, edgeOpacity: 0.6 });
  for (let k = 0; k < 10; k++) cyl(root, 0.045, 0.045, 0.9, M.body(0xc8d4ea, 0.35, 0.2), -1.15 + k * 0.255, -1.72, { seg: 8 });
  mesh(g("ped", () => prism(2.7, 0.38, 0.25)), M.body(0x1d2d48), 0, 1.0, -1.85, root);
  const dome = mesh(new THREE.SphereGeometry(0.5, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x223a5e, metalness: 0.8, roughness: 0.25, emissive: new THREE.Color(violet), emissiveIntensity: 0.55 }), 0, 1.0, -2.4, root);
  ring(root, 0.5, 0.02, M.glow(cyan, 2.5), 0, 1.02, -2.4);
  [[-2.8, 0.4, 0.9, 2.0, 1.2], [2.8, 0.4, 0.9, 2.0, 1.4], [-2.6, 3.3, 1.6, 0.8, 0.9], [2.6, 3.3, 1.6, 0.8, 1.0], [-2.9, -2.6, 1.0, 1.2, 1.6]].forEach(([x, z, w, d, h], k) => {
    block(root, w, h, d, M.windows(k % 2 ? violet : cyan, 6, 4, 0.6, 30 + k, 0x142039), x, z, { edge: k % 2 ? violet : cyan, edgeOpacity: 0.6 });
    block(root, w * 1.02, 0.04, d * 1.02, M.glow(k % 2 ? violet : green, 2), x, z, { y: h });
  });
  cyl(root, 0.55, 0.55, 1.1, M.glass(cyan), 0.2, 3.4, { seg: 28 });
  ring(root, 0.56, 0.02, M.glow(green, 2.5), 0.2, 1.1, 3.4);
  const track = mesh(new THREE.RingGeometry(0.55, 0.75, 32), new THREE.MeshStandardMaterial({ color: 0x5a1f2c, emissive: 0x3a0f1a, emissiveIntensity: 0.4, side: THREE.DoubleSide }), 2.9, 0.03, -2.6, root);
  track.rotation.x = -Math.PI / 2; track.scale.set(1.5, 1, 1);
  const field = mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x0e3a20, emissiveIntensity: 0.4 }), 2.9, 0.035, -2.6, root); field.rotation.x = -Math.PI / 2; field.scale.set(1.5, 1, 1);
  block(root, 0.34, 2.6, 0.34, M.body(0x1b2a44, 0.5, 0.6), -1.2, 1.5, { edge: violet, edgeOpacity: 0.6 });
  mesh(new THREE.CircleGeometry(0.12, 24), M.glow(green, 2.5), -1.2, 2.2, 1.68, root);
  const spire = mesh(new THREE.ConeGeometry(0.26, 0.6, 4), M.body(0x2a3d63, 0.4, 0.7), -1.2, 2.9, 1.5, root); spire.rotation.y = Math.PI / 4;
  const hand = mesh(new THREE.BoxGeometry(0.012, 0.1, 0.01).translate(0, 0.05, 0), M.glow(0xffffff, 3), -1.2, 2.2, 1.69, root);
  [[-0.9, 1.0], [0.9, 1.0], [-0.9, -0.2], [0.9, -0.2], [-3.6, 1.8], [3.6, 1.8], [1.2, 2.8], [-0.7, 2.9], [3.6, -1.6]].forEach(([x, z]) => tree(root, x, z, 1, 0x2bb07a));
  for (let k = -3; k <= 3; k++) lamp(root, k * 1.1, -1.0, green, 0.45);
  const light = new THREE.PointLight(cyan, 11, 9, 1.6); light.position.set(0, 2.4, 0); root.add(light);
  root.userData.animate = (t) => { hand.rotation.z = -t * 0.6; dome.material.emissiveIntensity = 0.45 + Math.sin(t * 1.5) * 0.2; };
  root.userData.keyLight = light;
  return root;
}

function generic(accent) {
  const root = slab(accent);
  for (let i = 0; i < 5; i++) block(root, 0.7, 1 + i * 0.4, 0.7, M.windows(accent, 4, 10, 0.5, 40 + i), -2 + i, 0, { edge: accent });
  root.userData.animate = () => {};
  return root;
}

export function buildZone(themeKey, accentHex) {
  const accent = new THREE.Color(accentHex).getHex();
  const fn = { industrial, residential, commercial, university }[themeKey] || generic;
  const grp = fn(accent);
  grp.userData.theme = themeKey;
  return grp;
}
export const ZONE_HALF = HALF;
