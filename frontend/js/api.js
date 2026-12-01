// =====================================================================
// api.js — talks to the Flask integration layer (which drives the C++
// engine). Falls back to the clearly-labelled demo engine only when the
// backend is unreachable. Holds the single shared state store.
// =====================================================================
import { demoEngine } from "./demo-engine.js";

const listeners = new Set();
export const store = {
  mode: "connecting", // "cpp" | "demo" | "connecting"
  state: null,
  last: null, // last response
  subscribe(fn) { listeners.add(fn); if (this.state) fn(this.state, this.last); return () => listeners.delete(fn); },
  set(resp) {
    this.last = resp;
    if (resp && resp.state) {
      this.state = resp.state;
      listeners.forEach((fn) => fn(this.state, resp));
    }
  },
};

const modeListeners = new Set();
export const onMode = (fn) => { modeListeners.add(fn); fn(store.mode); };
const setMode = (m) => { store.mode = m; modeListeners.forEach((fn) => fn(m)); };

async function http(path, opts = {}) {
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...opts });
  const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}

async function call(cppPath, opts, demoFn) {
  let resp;
  if (store.mode === "demo") resp = demoFn();
  else {
    try { resp = await http(cppPath, opts); }
    catch (e) {
      if (e.status === 400) throw e; // validation errors are real answers
      console.warn("[EnergyMind] backend unreachable, switching to demo mode:", e.message);
      setMode("demo");
      resp = demoFn();
    }
  }
  store.set(resp);
  return resp;
}

export const api = {
  async connect() {
    try {
      const resp = await http("/api/state");
      setMode("cpp");
      store.set(resp);
    } catch (e) {
      console.warn("[EnergyMind] C++ backend not available:", e.message);
      setMode("demo");
      store.set(demoEngine.wrap("STATE", ""));
    }
    return store.mode;
  },
  displayZones: () => call("/api/ops/1", {}, () => demoEngine.op1()),
  addReading: (zoneId, timestamp, kwh) =>
    call("/api/ops/2", { method: "POST", body: JSON.stringify({ zoneId, timestamp, kwh }) }, () => demoEngine.op2(zoneId, timestamp, kwh)),
  logs: (id) => call(`/api/ops/3/${id}`, {}, () => demoEngine.op3(id)),
  searchBST: (id) => call(`/api/ops/4/${id}`, {}, () => demoEngine.op4(id)),
  avlRange: (min, max) => call(`/api/ops/5?min=${encodeURIComponent(min)}&max=${encodeURIComponent(max)}`, {}, () => demoEngine.op5(min, max)),
  heap: () => call("/api/ops/6", {}, () => demoEngine.op6()),
  graph: () => call("/api/ops/7", {}, () => demoEngine.op7()),
  recommend: () => call("/api/ops/8", {}, () => demoEngine.op8()),
  reset: () => call("/api/reset", { method: "POST" }, () => { demoEngine.reset(); return demoEngine.wrap("RESET", "Demo grid reloaded.\n"); }),
};

// ---------- derived values shared by several views (pure functions of the C++ state)
export const ZONE_THEME = {
  101: { key: "industrial", colors: ["#FFD600", "#FF8A00", "#00C8FF"], accent: "#FFD600", short: "Industrial" },
  102: { key: "residential", colors: ["#00F0FF", "#00C8FF", "#A855F7"], accent: "#00F0FF", short: "Residential" },
  103: { key: "commercial", colors: ["#A855F7", "#00C8FF", "#7928CA"], accent: "#A855F7", short: "Commercial" },
  104: { key: "university", colors: ["#00F0FF", "#7928CA", "#3DDC97"], accent: "#3DDC97", short: "University" },
};
export const themeFor = (id) => ZONE_THEME[id] || { key: "generic", colors: ["#00C8FF", "#A855F7", "#00F0FF"], accent: "#00C8FF", short: `Zone ${id}` };

export const util = (z) => (z.maxCapacity ? (z.currentLoad / z.maxCapacity) * 100 : 0);
export const statusOf = (z) => {
  const u = util(z);
  if (u > 100) return { cls: "is-over", label: "Over capacity" };
  if (u >= 80) return { cls: "is-high", label: "High load · ≥ 80% optimizer threshold" };
  return { cls: "", label: "Normal operation" };
};
export const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export function uniqueEdges(state) {
  const seen = new Set(), out = [];
  state.graph.vertices.forEach((v) => v.edges.forEach((e) => {
    const a = Math.min(v.zone.id, e.dest), b = Math.max(v.zone.id, e.dest), k = `${a}-${b}-${e.lineCapacity}-${e.transmissionLoss}`;
    if (!seen.has(k)) { seen.add(k); out.push({ a, b, lineCapacity: e.lineCapacity, transmissionLoss: e.transmissionLoss }); }
  }));
  return out;
}

export function summary(state) {
  const zones = state.zones;
  const load = zones.reduce((s, z) => s + z.currentLoad, 0);
  const cap = zones.reduce((s, z) => s + z.maxCapacity, 0);
  const low = zones.reduce((m, z) => (!m || z.currentLoad < m.currentLoad ? z : m), null);
  return {
    zones: zones.length, load, cap, avail: cap - load, util: cap ? (load / cap) * 100 : 0,
    peak: state.peak, low, logs: state.totalLogs, edges: uniqueEdges(state).length,
    hot: zones.filter((z) => util(z) >= 80).length,
  };
}
export const zoneById = (state, id) => state.zones.find((z) => z.id === id);
export const logsFor = (state, id) => state.logs.items.filter((l) => l.zoneID === id);
