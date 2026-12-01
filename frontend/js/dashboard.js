// =====================================================================
// dashboard.js — Energy Intelligence Center + zone information centre.
// All values are derived from the latest C++ state snapshot.
// =====================================================================
import { store, summary, util, statusOf, themeFor, round, zoneById, logsFor } from "./api.js";
import { readingsChart, loadBars } from "./charts.js";
import { ZoneViewer } from "./zone-viewer.js";

const $ = (s, r = document) => r.querySelector(s);
const counters = new Map();

function animateCount(el, to, decimals = 0) {
  const from = counters.get(el) ?? 0;
  counters.set(el, to);
  const fmt = (v) => v.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  if (!window.gsap) { el.textContent = fmt(to); return; }
  const o = { v: from };
  gsap.to(o, { v: to, duration: 1.4, ease: "power3.out", onUpdate: () => (el.textContent = fmt(o.v)) });
}

// ------------------------------------------------------------ intelligence centre
export function initDashboard() {
  let seen = false;
  const section = $("#intelligence");
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !seen) { seen = true; render(store.state); } }, { threshold: 0.15 }).observe(section);

  function render(state) {
    if (!state || !seen) return;
    const s = summary(state);
    const vals = { zones: [s.zones, 0], load: [s.load, 0], cap: [s.cap, 0], avail: [s.avail, 0], util: [s.util, 1], logs: [s.logs, 0], edges: [s.edges, 0], hot: [s.hot, 0], peakLoad: [s.peak.currentLoad, 0] };
    document.querySelectorAll("[data-count]").forEach((el) => { const [v, d] = vals[el.dataset.count] || [0, 0]; animateCount(el, v, d); });
    const C = 2 * Math.PI * 122;
    $("#coreGauge").style.strokeDashoffset = C * (1 - Math.min(s.util, 100) / 100);
    // highest-load card reads the Max-Heap root (state.peak = heapArray[0])
    const p = s.peak, pu = util(p);
    $("#peakName").textContent = p.name || "—";
    $("#peakCap").textContent = p.maxCapacity;
    $("#peakBar").style.width = Math.min(pu, 100) + "%";
    $("#peakMeta").textContent = `ID ${p.id} · ${round(pu, 1)}% utilised · ${round(p.maxCapacity - p.currentLoad, 1)} kW remaining · ${statusOf(p).label}`;
    $("#peakCard").classList.toggle("is-over", pu > 100);
    $("#lowName").textContent = s.low ? s.low.name : "—";
    $("#lowLoad").textContent = s.low ? `${round(s.low.currentLoad, 1)} kW · Hash Table scan` : "—";
    $("#edgeCountLabel").textContent = s.edges;
    loadBars($("#intelChart"), state.zones, (id) => themeFor(id).accent);
    // leaderboard: zones from the hash table ranked by load; the crown goes to the Max-Heap root
    const ranked = [...state.zones].sort((a, b) => b.currentLoad - a.currentLoad);
    $("#leaderboard").innerHTML = `<table class="dtable"><thead><tr><th>#</th><th>Zone</th><th>Load</th><th>Utilisation</th><th>Remaining</th><th>Readings</th><th>Status</th></tr></thead><tbody>${ranked.map((z, i) => {
      const u = util(z), c = u >= 80 ? "#facc15" : themeFor(z.id).accent, isPeak = z.id === s.peak.id;
      const st = u > 100 ? '<span class="pill is-over">Over capacity</span>' : u >= 80 ? '<span class="pill is-high">High load</span>' : '<span class="pill">Normal</span>';
      return `<tr style="--c:${c}"><td class="rank">${String(i + 1).padStart(2, "0")}</td>
        <td><div class="zone"><i>${z.id}</i><span><b>${z.name}${isPeak ? ' <span style="color:#facc15">▲ heap root</span>' : ""}</b><small>ZONE ${z.id}</small></span></div></td>
        <td class="num">${round(z.currentLoad, 1)} <span class="muted">/ ${z.maxCapacity} kW</span></td>
        <td><div style="display:flex;align-items:center;gap:12px"><div class="meter"><span style="width:${Math.max(2, Math.min(100, u))}%"></span><i></i></div><span class="num">${round(u, 1)}%</span></div></td>
        <td class="num">${round(z.maxCapacity - z.currentLoad, 1)} <span class="muted">kW</span></td>
        <td class="num">${logsFor(state, z.id).length}</td><td>${st}</td></tr>`;
    }).join("")}</tbody></table>`;
  }
  store.subscribe((st) => render(st));
}

// ------------------------------------------------------------ zone chips + info centre
export function initZonePanel(grid) {
  const viewer = new ZoneViewer(document.getElementById("zoneViewer"));
  const panel = $("#zonePanel");
  const chips = $("#zoneChips");
  let current = null;

  function chipsRender(state) {
    chips.innerHTML = state.zones.map((z) => {
      const th = themeFor(z.id);
      return `<button type="button" class="chip${current === z.id ? " is-active" : ""}" style="--c:${th.accent}" data-zone="${z.id}" aria-pressed="${current === z.id}"><i></i>${z.name}</button>`;
    }).join("");
  }
  chips.addEventListener("click", (e) => {
    const b = e.target.closest("[data-zone]"); if (!b) return;
    const id = +b.dataset.zone;
    current === id ? close() : open(id);
  });

  function fill(state) {
    if (current == null) return;
    const z = zoneById(state, current); if (!z) return close();
    const th = themeFor(z.id), u = util(z), st = statusOf(z);
    panel.style.setProperty("--c", th.accent);
    $("#zpId").textContent = z.id;
    $("#zpName").textContent = z.name;
    const tag = $("#zpStatus"); tag.textContent = st.label; tag.className = "status-tag " + st.cls;
    $("#zpGauge").style.strokeDashoffset = 527.8 * (1 - Math.min(u, 100) / 100);
    animateCount($("#zpUtil"), u, 1);
    animateCount($("#zpLoad"), z.currentLoad, 1);
    $("#zpCap").textContent = z.maxCapacity;
    animateCount($("#zpRemain"), z.maxCapacity - z.currentLoad, 1);
    const logs = logsFor(state, z.id);
    $("#zpLogs").textContent = logs.length;
    $("#zpBar").style.width = Math.min(u, 100) + "%";
    readingsChart($("#zpChart"), logs, th.accent);
    const v = state.graph.vertices.find((x) => x.zone.id === z.id);
    $("#zpLinks").innerHTML = (v?.edges || []).map((e) => {
      const d = zoneById(state, e.dest);
      return `<li><span>${d ? d.name : "Zone " + e.dest} <small class="tiny">ID ${e.dest}</small></span><b>${e.lineCapacity} kW</b><em>${e.transmissionLoss}% loss</em></li>`;
    }).join("") || "<li>No connections in the graph.</li>";
  }

  function open(id) {
    current = id;
    panel.classList.add("is-open"); panel.setAttribute("aria-hidden", "false");
    grid.focus(id);
    const z0 = zoneById(store.state, id); if (z0) viewer.open(z0);
    fill(store.state); chipsRender(store.state);
    if (matchMedia("(max-width: 920px)").matches) setTimeout(() => panel.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
  }
  function close() {
    current = null;
    panel.classList.remove("is-open"); panel.setAttribute("aria-hidden", "true");
    grid.unfocus(); viewer.close(); chipsRender(store.state);
  }
  $("#zpClose").addEventListener("click", close);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && current != null && document.getElementById("opDialog").hidden) close(); });
  grid.onSelect = (id) => (current === id ? close() : open(id));

  store.subscribe((state) => { chipsRender(state); fill(state); if (current != null) { const z = zoneById(state, current); z && viewer.update(z); } });
  return { open, close };
}
