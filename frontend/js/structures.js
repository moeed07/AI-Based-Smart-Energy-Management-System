// =====================================================================
// structures.js — SVG drawings of the real C++ trees and heap.
// Node positions are keyed, so when the C++ AVL rotates after an insert
// the nodes glide to their new places (the rotation is visible).
// =====================================================================
const NS = "http://www.w3.org/2000/svg";
const memory = new WeakMap(); // container -> Map(key -> {x,y})

function layoutTree(root, keyFn) {
  const nodes = [], edges = [];
  let i = 0, maxDepth = 0;
  (function walk(n, d, parent) {
    if (!n) return;
    walk(n.left, d + 1, n);
    const item = { n, key: keyFn(n), d, x: i++, parent };
    nodes.push(item); maxDepth = Math.max(maxDepth, d);
    walk(n.right, d + 1, n);
  })(root, 0, null);
  const byNode = new Map(nodes.map((it) => [it.n, it]));
  nodes.forEach((it) => it.parent && edges.push([byNode.get(it.parent), it]));
  return { nodes, edges, count: i, maxDepth };
}

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent && parent.appendChild(e);
  return e;
}

/**
 * Draw a binary tree.
 * opts: keyFn(node) unique key, label(node), sub(node), cls(node), badge(node)
 */
export function drawTree(container, root, opts) {
  const { keyFn, label, sub = () => "", cls = () => "", badge = () => "" } = opts;
  const { nodes, edges, count, maxDepth } = layoutTree(root, keyFn);
  const gapX = 92, gapY = 86, pad = 46;
  const W = Math.max(count, 1) * gapX + pad, H = (maxDepth + 1) * gapY + pad;
  const prev = memory.get(container) || new Map();
  const next = new Map();
  container.innerHTML = "";
  if (!root) { container.innerHTML = '<p class="tiny">The structure is empty.</p>'; return; }
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "ds-viz", role: "img" }, container);
  svg.style.maxHeight = Math.min(H * 1.2, 520) + "px";
  const pos = (it) => ({ x: pad / 2 + it.x * gapX + gapX / 2, y: pad / 2 + it.d * gapY + 26 });
  const eg = el("g", {}, svg), ng = el("g", {}, svg);
  edges.forEach(([a, b]) => {
    const pa = pos(a), pb = pos(b);
    el("line", { x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, class: "edge", "data-to": b.key }, eg);
  });
  nodes.forEach((it) => {
    const p = pos(it); next.set(it.key, p);
    const g = el("g", { class: `node ${cls(it.n)}`, "data-key": it.key, transform: `translate(${p.x} ${p.y})` }, ng);
    el("circle", { r: 26 }, g);
    const t = el("text", { y: -4 }, g); t.textContent = label(it.n);
    const s = el("text", { y: 11, class: "sub" }, g); s.textContent = sub(it.n);
    const b = badge(it.n); if (b) { const bt = el("text", { y: -34, class: "badge" }, g); bt.textContent = b; }
    // glide from where this key was last time (shows AVL rotations / heap swaps)
    const old = prev.get(it.key);
    if (old && window.gsap && (old.x !== p.x || old.y !== p.y)) {
      const o = { ...old };
      gsap.to(o, { x: p.x, y: p.y, duration: 0.9, ease: "power3.inOut", onUpdate: () => g.setAttribute("transform", `translate(${o.x} ${o.y})`) });
    } else if (!old && prev.size && window.gsap) {
      gsap.from(g, { opacity: 0, scale: 0.3, transformOrigin: "center", duration: 0.6, ease: "back.out(2)" });
    }
  });
  memory.set(container, next);
}

/** Highlight a sequence of node keys one after another (search traversal). */
export function animatePath(container, keys, { hitKey = null, step = 520 } = {}) {
  container.querySelectorAll(".node").forEach((n) => n.classList.remove("is-visit", "is-hit"));
  container.querySelectorAll(".edge").forEach((e) => e.classList.remove("is-hot"));
  return new Promise((resolve) => {
    keys.forEach((k, i) => setTimeout(() => {
      const n = container.querySelector(`.node[data-key="${CSS.escape(String(k))}"]`);
      const e = container.querySelector(`.edge[data-to="${CSS.escape(String(k))}"]`);
      n && n.classList.add(k === hitKey ? "is-hit" : "is-visit");
      e && i > 0 && e.classList.add("is-hot");
      if (i === keys.length - 1) setTimeout(resolve, 300);
    }, i * step));
    if (!keys.length) resolve();
  });
}

/** Turn the heap array into a node tree (children at 2i+1, 2i+2) and draw it. */
export function drawHeap(container, items, opts) {
  const build = (i) => (i < items.length ? { zone: items[i], idx: i, left: build(2 * i + 1), right: build(2 * i + 2) } : null);
  drawTree(container, build(0), {
    keyFn: (n) => n.zone.id,
    label: (n) => n.zone.id,
    sub: (n) => `${n.zone.currentLoad} kW`,
    cls: (n) => (n.idx === 0 ? "is-root" : ""),
    badge: (n) => `[${n.idx}]`,
    ...opts,
  });
}
