// =====================================================================
// DEMO ENGINE — used ONLY when the Flask + C++ backend cannot be reached.
// A line-by-line JavaScript mirror of the C++ classes so the interface can
// still be shown. Everything it returns is marked source:"demo" and the UI
// labels it clearly. It never claims to be the C++ engine.
// =====================================================================

const fmt = (n) => String(+Number(n).toPrecision(6)); // like cout's default precision

class DemoEngine {
  constructor() { this.reset(); }

  reset() {
    this.TABLE_SIZE = 31;
    this.table = Array.from({ length: 31 }, () => []); // separate chaining (head insert)
    this.logs = []; this.logCapacity = 10;
    this.bst = null; this.avl = null;
    this.heap = []; this.heapCapacity = 10;
    this.vertices = [];
    // loadInitialGrid() from main.cpp
    const z = [
      [101, "Industrial Sector", 420, 500], [102, "Residential North", 180, 400],
      [103, "Commercial Hub", 310, 450], [104, "University Campus", 140, 350],
    ].map(([id, name, l, c]) => ({ id, name, currentLoad: l, maxCapacity: c }));
    z.forEach((x) => this.addZone({ ...x }));
    z.forEach((x) => (this.bst = this.insertBST(this.bst, { ...x })));
    z.forEach((x) => (this.avl = this.insertAVL(this.avl, { ...x })));
    z.forEach((x) => this.vertices.push({ zone: { ...x }, edges: [] }));
    z.forEach((x) => this.pushHeap({ ...x }));
    this.addLine(101, 102, 200, 2.5); this.addLine(101, 103, 150, 4.1);
    this.addLine(102, 104, 180, 1.8); this.addLine(103, 104, 220, 3.0);
    [[101, "08:00 AM", 390], [101, "09:00 AM", 420], [102, "09:00 AM", 180], [103, "09:00 AM", 310], [104, "09:00 AM", 140]]
      .forEach(([id, t, k]) => this.addLog(id, t, k));
  }

  // ---- hash table + dynamic array
  hash(id) { return Math.abs(id) % this.TABLE_SIZE; }
  findZone(id) { return this.table[this.hash(id)].find((z) => z.id === id) || null; }
  addZone(z) { const e = this.findZone(z.id); if (e) Object.assign(e, z); else this.table[this.hash(z.id)].unshift(z); }
  addLog(id, t, k) {
    if (this.logs.length === this.logCapacity) this.logCapacity *= 2;
    this.logs.push({ zoneID: id, timestamp: t, kWh: k });
    const z = this.findZone(id); if (z) z.currentLoad = k;
  }
  avg(id) { const l = this.logs.filter((x) => x.zoneID === id); return l.length ? l.reduce((s, x) => s + x.kWh, 0) / l.length : 0; }

  // ---- BST
  insertBST(n, z) {
    if (!n) return { zone: z, left: null, right: null };
    if (z.id < n.zone.id) n.left = this.insertBST(n.left, z);
    else if (z.id > n.zone.id) n.right = this.insertBST(n.right, z);
    else n.zone = z;
    return n;
  }
  // ---- AVL (same comparisons, including the stale-entry behaviour)
  h(n) { return n ? n.height : 0; }
  bal(n) { return n ? this.h(n.left) - this.h(n.right) : 0; }
  rr(y) { const x = y.left, t = x.right; x.right = y; y.left = t; y.height = Math.max(this.h(y.left), this.h(y.right)) + 1; x.height = Math.max(this.h(x.left), this.h(x.right)) + 1; return x; }
  lr(x) { const y = x.right, t = y.left; y.left = x; x.right = t; x.height = Math.max(this.h(x.left), this.h(x.right)) + 1; y.height = Math.max(this.h(y.left), this.h(y.right)) + 1; return y; }
  insertAVL(n, z) {
    if (!n) return { zone: z, left: null, right: null, height: 1 };
    if (z.currentLoad < n.zone.currentLoad) n.left = this.insertAVL(n.left, z);
    else if (z.currentLoad > n.zone.currentLoad) n.right = this.insertAVL(n.right, z);
    else if (z.id < n.zone.id) n.left = this.insertAVL(n.left, z);
    else if (z.id > n.zone.id) n.right = this.insertAVL(n.right, z);
    else { n.zone = z; return n; }
    n.height = 1 + Math.max(this.h(n.left), this.h(n.right));
    const b = this.bal(n);
    if (b > 1 && z.currentLoad < n.left.zone.currentLoad) return this.rr(n);
    if (b < -1 && z.currentLoad > n.right.zone.currentLoad) return this.lr(n);
    if (b > 1 && z.currentLoad > n.left.zone.currentLoad) { n.left = this.lr(n.left); return this.rr(n); }
    if (b < -1 && z.currentLoad < n.right.zone.currentLoad) { n.right = this.rr(n.right); return this.lr(n); }
    return n;
  }
  // ---- heap
  up(i) { const a = this.heap; while (i > 0) { const p = (i - 1) >> 1; if (a[i].currentLoad > a[p].currentLoad) { [a[i], a[p]] = [a[p], a[i]]; i = p; } else break; } }
  down(i) { const a = this.heap; for (;;) { let m = i; const l = 2 * i + 1, r = 2 * i + 2; if (l < a.length && a[l].currentLoad > a[m].currentLoad) m = l; if (r < a.length && a[r].currentLoad > a[m].currentLoad) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } }
  pushHeap(z) {
    const i = this.heap.findIndex((x) => x.id === z.id);
    if (i >= 0) { this.heap[i] = z; this.up(i); this.down(i); return; }
    if (this.heap.length === this.heapCapacity) this.heapCapacity *= 2;
    this.heap.push(z); this.up(this.heap.length - 1);
  }
  // ---- graph
  vIdx(id) { return this.vertices.findIndex((v) => v.zone.id === id); }
  addLine(a, b, cap, loss) {
    const i = this.vIdx(a), j = this.vIdx(b); if (i < 0 || j < 0) return;
    this.vertices[i].edges.unshift({ dest: b, lineCapacity: cap, transmissionLoss: loss });
    this.vertices[j].edges.unshift({ dest: a, lineCapacity: cap, transmissionLoss: loss });
  }

  clone(o) { return JSON.parse(JSON.stringify(o)); }
  state() {
    const zones = [], buckets = [];
    this.table.forEach((chain, index) => { if (chain.length) { buckets.push({ index, chain: chain.map((z) => z.id) }); zones.push(...chain); } });
    const avlOut = (n) => n && { zone: n.zone, height: n.height, balance: this.bal(n), left: avlOut(n.left), right: avlOut(n.right) };
    return this.clone({
      zones, hashTable: { size: 31, buckets },
      logs: { count: this.logs.length, capacity: this.logCapacity, items: this.logs.map((l, index) => ({ index, ...l })) },
      heap: { size: this.heap.length, capacity: this.heapCapacity, items: this.heap },
      graph: { vertices: this.vertices }, bst: this.bst, avl: avlOut(this.avl),
      totalLogs: this.logs.length, peak: this.heap[0] || { id: 0, name: "", currentLoad: 0, maxCapacity: 100 },
    });
  }
  wrap(op, console, extra = {}) { return { ok: true, op, console, ...extra, state: this.state(), source: "demo" }; }

  // ---- the eight operations
  op1() {
    let c = "\nRegistered Grid Zones\n";
    this.table.forEach((ch) => ch.forEach((z) => (c += `ID: ${z.id}\nName: ${z.name}\nCurrent Load: ${fmt(z.currentLoad)} kW\nMax Capacity: ${fmt(z.maxCapacity)} kW\n\n`)));
    return this.wrap("OP1", c);
  }
  op2(id, time, kwh) {
    const zone = this.findZone(id);
    if (!zone) return this.wrap("OP2", "Zone ID not found.\n", { found: false, spike: false });
    const avg = this.avg(id), prev = zone.currentLoad;
    this.addLog(id, time, kwh);
    this.bst = this.insertBST(this.bst, { ...zone });
    this.avl = this.insertAVL(this.avl, { ...zone });
    const v = this.vertices[this.vIdx(id)]; if (v) { v.zone.currentLoad = kwh; this.pushHeap({ ...v.zone }); }
    const spike = avg > 0 && kwh > avg * 1.25;
    let c = "Reading recorded successfully.\n";
    if (spike) c += `AI Anomaly Alert: Usage spiked above average (${fmt(avg)} kWh)!\n`;
    return this.wrap("OP2", c, { found: true, spike, average: avg, previousLoad: prev, zone: { ...zone } });
  }
  op3(id) {
    let c = `\nEnergy Logs for Zone ${id}\n`; let f = false;
    this.logs.forEach((l) => { if (l.zoneID === id) { c += `Time: ${l.timestamp} | Usage: ${fmt(l.kWh)} kWh\n`; f = true; } });
    if (!f) c += "No logs recorded for this zone.\n";
    return this.wrap("OP3", c, { zoneID: id, average: this.avg(id) });
  }
  op4(id) {
    const path = []; let n = this.bst, found = null;
    while (n) { path.push(n.zone.id); if (id === n.zone.id) { found = n.zone; break; } n = id < n.zone.id ? n.left : n.right; }
    const c = found ? `Found -> Name: ${found.name} | Load: ${fmt(found.currentLoad)} / ${fmt(found.maxCapacity)} kW\n` : "Zone not found in archive.\n";
    return this.wrap("OP4", c, { found: !!found, result: found, path });
  }
  op5(mn, mx) {
    let r = "\nAVL Usage Ranking (Lowest to Highest kW)\n";
    const ino = (n) => { if (!n) return; ino(n.left); r += `Load: ${fmt(n.zone.currentLoad)} kW | Zone: ${n.zone.name} (ID: ${n.zone.id})\n`; ino(n.right); };
    if (!this.avl) r += "No zones indexed yet.\n"; else ino(this.avl);
    let q = `\nZones Consuming Between ${fmt(mn)} kW and ${fmt(mx)} kW\n`; const trace = [];
    const rq = (n) => {
      if (!n) return; const L = n.zone.currentLoad;
      trace.push({ id: n.zone.id, load: L, match: L >= mn && L <= mx });
      if (mn < L) rq(n.left);
      if (L >= mn && L <= mx) q += `Zone ID: ${n.zone.id} | Name: ${n.zone.name} | Load: ${fmt(L)} / ${fmt(n.zone.maxCapacity)} kW\n`;
      if (mx > L) rq(n.right);
    };
    if (!this.avl) q += "No zones indexed yet.\n"; else rq(this.avl);
    return this.wrap("OP5", r + q, { rankingConsole: r, rangeConsole: q, min: mn, max: mx, trace });
  }
  op6() {
    const t = this.heap[0];
    return this.wrap("OP6", t ? `\nPeak Load Monitor (Max-Heap Root)\nHighest Load Zone: ${t.name} (ID: ${t.id})\nCurrent Load: ${fmt(t.currentLoad)} / ${fmt(t.maxCapacity)} kW\n` : "\nPeak Load Monitor (Max-Heap Root)\nNo zones monitored yet.\n");
  }
  op7() {
    let c = "\nPower Grid Network (Weighted Graph)\n";
    this.vertices.forEach((v) => { c += `Zone ${v.zone.id} (${v.zone.name}) [${fmt(v.zone.currentLoad)}/${fmt(v.zone.maxCapacity)} kW] -> `; v.edges.forEach((e) => (c += `Zone ${e.dest} (Cap: ${fmt(e.lineCapacity)} kW, Loss: ${fmt(e.transmissionLoss)}%) | `)); c += "\n"; });
    return this.wrap("OP7", c);
  }
  op8() {
    const peak = this.heap[0]; let c = "Checking highest load zone automatically\n";
    const rec = { status: "unknown" };
    const si = this.vIdx(peak.id);
    if (si < 0) { c += "Zone not found in grid network.\n"; rec.status = "not-found"; return this.wrap("OP8", c, { target: peak, recommendation: rec }); }
    const src = this.vertices[si].zone; const usage = (src.currentLoad / src.maxCapacity) * 100;
    c += `\nSmart Load Distribution Analysis\nTarget Zone: ${src.name} (Usage: ${fmt(usage)}%)\n`;
    Object.assign(rec, { targetName: src.name, usagePercent: +fmt(usage) });
    if (usage < 80) { c += "Status: Normal. No load shifting required.\n"; rec.status = "normal"; return this.wrap("OP8", c, { target: peak, recommendation: rec }); }
    const excess = src.currentLoad - src.maxCapacity * 0.75;
    let best = -1, low = 999999, amt = 0;
    this.vertices[si].edges.forEach((e) => {
      const ni = this.vIdx(e.dest); if (ni < 0) return;
      const nb = this.vertices[ni].zone; const spare = nb.maxCapacity * 0.8 - nb.currentLoad;
      if (spare > 0 && e.transmissionLoss < low) { low = e.transmissionLoss; best = ni; amt = Math.min(excess < spare ? excess : spare, e.lineCapacity); }
    });
    if (best < 0 || amt <= 0) { c += "Alert: Zone overloaded, but no connected neighbor has spare capacity.\n"; rec.status = "no-capacity"; return this.wrap("OP8", c, { target: peak, recommendation: rec }); }
    const r = this.vertices[best].zone;
    c += `Alert: Overload detected (${fmt(excess)} kW above safe threshold).\nAI Recommendation: Shift ${fmt(amt)} kW to ${r.name} (ID: ${r.id}) with ${fmt(low)}% line loss.\n`;
    Object.assign(rec, { status: "shift", excessLoad: +fmt(excess), transferAmount: +fmt(amt), receiverName: r.name, receiverId: r.id, transmissionLoss: low });
    return this.wrap("OP8", c, { target: peak, recommendation: rec });
  }
}

export const demoEngine = new DemoEngine();
