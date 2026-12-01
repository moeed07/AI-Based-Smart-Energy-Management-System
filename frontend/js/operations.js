// =====================================================================
// operations.js — the eight menu operations of main.cpp, each wired to
// its C++ function through the API, with a visual of the real structure.
// =====================================================================
import { api, store, util, round, themeFor, zoneById, logsFor, statusOf } from "./api.js";
import { readingsChart } from "./charts.js";
import { drawTree, animatePath, drawHeap } from "./structures.js";
import { createNetwork } from "./network3d.js";
import { sound } from "./sound.js";
import { toast } from "./ui.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const OPS = [
  { n: 1, icon: "database", c: "#A855F7", title: "Grid zone registry", short: "Zone registry", desc: "List every registered zone with its load, capacity and utilisation.", ds: "Hash Table · separate chaining", fn: "Gridstorage::displayAllZones()" },
  { n: 2, icon: "circle-plus", c: "#00F0FF", title: "Add energy reading", short: "Add reading", desc: "Log a new kWh reading, update the zone's load and check for a spike.", ds: "Dynamic Array", fn: "Gridstorage::addEnergyLog() + BST/AVL/Heap updates" },
  { n: 3, icon: "chart-spline", c: "#00C8FF", title: "Energy log history", short: "Log history", desc: "Every reading stored for one zone, with its count and average.", ds: "Dynamic Array", fn: "Gridstorage::displayLogsByZone()" },
  { n: 4, icon: "search", c: "#3DDC97", title: "Archived zone search", short: "BST search", desc: "Find a zone by ID by walking the archive tree from its root.", ds: "Binary Search Tree", fn: "Usageanalytics::findArchivedZone()" },
  { n: 5, icon: "list-ordered", c: "#7928CA", title: "Usage ranking & range query", short: "AVL ranking", desc: "Zones from lowest to highest load, and every zone inside a kW range.", ds: "AVL Tree", fn: "Usageanalytics::displaySortedUsageAVL() + searchUsageRange()" },
  { n: 6, icon: "flame", c: "#FFD600", title: "Highest load monitor", short: "Peak monitor", desc: "The zone at the root of the heap: the one drawing the most power.", ds: "Max-Heap", fn: "Loadoptimizer::displayTopLoadZones()" },
  { n: 7, icon: "waypoints", c: "#00C8FF", title: "Power grid connections", short: "Grid network", desc: "Every power line with its capacity and transmission loss.", ds: "Weighted Graph · adjacency list", fn: "Loadoptimizer::displayGridTopology()" },
  { n: 8, icon: "bot", c: "#FF8A00", title: "AI load distribution", short: "VOLT analysis", desc: "VOLT checks the peak zone and recommends where to shift load.", ds: "Graph + Max-Heap", fn: "Loadoptimizer::recommendLoadDistribution()" },
];

const consoleBox = (text, id = "") => `<pre class="console${store.mode === "demo" ? " is-demo" : ""}" ${id ? `id="${id}"` : ""}>${esc(text || "(no output yet)")}</pre>`;
const zoneOptions = (sel) => store.state.zones.map((z) => `<option value="${z.id}" ${z.id === sel ? "selected" : ""}>${z.id} · ${esc(z.name)}</option>`).join("");
const nowStamp = () => new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

let dialog, content, current = 0, cleanup = null, hooks = {};

// ---- table cell helpers (shared by every data table)
const zoneCell = (z) => `<div class="zone"><i>${z.id}</i><span><b>${esc(z.name)}</b><small>ZONE ${z.id}</small></span></div>`;
const meter = (pct) => `<div class="meter"><span style="width:${Math.max(2, Math.min(100, pct))}%"></span><i></i></div>`;
const pillFor = (z) => { const u = util(z); return u > 100 ? '<span class="pill is-over">Over capacity</span>' : u >= 80 ? '<span class="pill is-high">High load</span>' : '<span class="pill">Normal</span>'; };

export function initOperations(h) {
  hooks = h;
  const grid = $("#opsGrid");
  grid.innerHTML = OPS.map((o) => `
    <button type="button" class="op-card" style="--c:${o.c}" data-op="${o.n}" aria-label="Operation ${o.n}: ${o.title}">
      <span class="op-card__top"><span class="op-card__icon"><i data-lucide="${o.icon}"></i></span><span class="op-card__no">OP ${String(o.n).padStart(2, "0")}</span></span>
      <h3>${o.title}</h3>
      <p>${o.desc}</p>
      <p class="op-card__ds">${o.ds}</p>
    </button>`).join("");
  grid.addEventListener("pointermove", (e) => {
    const c = e.target.closest(".op-card"); if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty("--mx", `${e.clientX - r.left}px`); c.style.setProperty("--my", `${e.clientY - r.top}px`);
  });
  grid.addEventListener("click", (e) => { const c = e.target.closest("[data-op]"); if (c) { sound.click(); openOp(+c.dataset.op, c); } });

  dialog = $("#opDialog"); content = $("#opContent");
  $("#opRail").innerHTML = OPS.map((o) => `<button type="button" class="rail-btn" style="--c:${o.c}" data-rail="${o.n}"><i data-lucide="${o.icon}"></i><span>${o.short}<br><small>${o.ds.split(" ·")[0]}</small></span></button>`).join("");
  $("#opRail").addEventListener("click", (e) => { const b = e.target.closest("[data-rail]"); if (b) openOp(+b.dataset.rail); });
  dialog.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeOp(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !dialog.hidden) closeOp(); });

  // keep an open operation in sync when another part of the page changes the data
  store.subscribe((state) => { if (!dialog.hidden && own === 0 && RENDER[current]?.sync) RENDER[current].sync(state); });
}

let opener = null;
export function openOp(n, from) {
  if (n === 8) { closeOp(); hooks.runVolt?.(); return; }
  opener = from || opener;
  cleanup?.(); cleanup = null;
  current = n;
  const o = OPS[n - 1];
  dialog.style.setProperty("--c", o.c);
  $("#opEyebrow").innerHTML = `<span>OP ${String(n).padStart(2, "0")}</span> ${o.ds}`;
  $("#opTitle").textContent = o.title;
  $("#opSub").textContent = `C++: ${o.fn}`;
  document.querySelectorAll("[data-rail]").forEach((b) => b.classList.toggle("is-active", +b.dataset.rail === n));
  if (dialog.hidden) {
    dialog.hidden = false; hooks.onOpen?.();
    window.gsap && gsap.fromTo(".op-dialog__frame", { opacity: 0, y: 30, scale: 0.98 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: "power3.out" });
  }
  content.scrollTop = 0;
  content.innerHTML = '<p class="tiny">Running C++ operation…</p>';
  RENDER[n].open().then(() => { window.lucide?.createIcons(); }).catch((e) => { content.innerHTML = `<div class="result is-bad"><h4>Operation failed</h4><p>${esc(e.message)}</p></div>`; });
  setTimeout(() => dialog.querySelector(".op-dialog__head [data-close]")?.focus(), 50);
}

export function closeOp() {
  if (!dialog || dialog.hidden) return;
  cleanup?.(); cleanup = null; current = 0;
  dialog.hidden = true; hooks.onClose?.();
  opener?.focus?.();
}

// calls made by the open panel itself must not trigger its own sync
let own = 0;
const run = async (thunk) => { own++; try { return await thunk(); } finally { own--; } };

// =================================================================== renderers
const RENDER = {
  // ----------------------------------------------------------------- OP1
  1: {
    async open() {
      const r = await run(() => api.displayZones());
      const st = r.state;
      content.innerHTML = `
        <div class="op-grid">
          <div class="op-box full">
            <h4 class="mini-h">Registered zones <small>walked bucket by bucket, like displayAllZones()</small></h4>
            <div class="table-wrap"><table class="dtable">
              <thead><tr><th>Zone</th><th>Current load</th><th>Max capacity</th><th>Utilisation</th><th>Status</th><th>Bucket</th></tr></thead>
              <tbody>${st.zones.map((z) => { const u = util(z); const b = st.hashTable.buckets.find((x) => x.chain.includes(z.id)); return `
                <tr style="--c:${u >= 80 ? "#facc15" : themeFor(z.id).accent}"><td>${zoneCell(z)}</td><td class="num">${round(z.currentLoad)} <span class="muted">kW</span></td><td class="num">${z.maxCapacity} <span class="muted">kW</span></td>
                <td><div style="display:flex;align-items:center;gap:12px">${meter(u)}<span class="num">${round(u)}%</span></div></td>
                <td>${pillFor(z)}</td><td class="num">[${b ? b.index : "—"}]</td></tr>`; }).join("")}</tbody>
            </table></div>
          </div>
          <div class="op-box">
            <h4 class="mini-h">Hash table · ${st.hashTable.size} buckets <small>index = zoneID % ${st.hashTable.size}</small></h4>
            <div class="buckets">${Array.from({ length: st.hashTable.size }, (_, i) => `<div class="bucket ${st.hashTable.buckets.some((b) => b.index === i) ? "is-used" : ""}" title="Bucket ${i}"><span>${i}</span></div>`).join("")}</div>
            <div class="chains">${st.hashTable.buckets.map((b) => `<div class="chain"><b>bucket[${b.index}]</b>${b.chain.map((id) => `<span>${id}</span>`).join("")}<span style="border:0;color:var(--ink-3)">nullptr</span></div>`).join("")}</div>
            <p class="tiny" style="margin-top:14px">Separate chaining: a collision adds a new Hashnode at the head of that bucket's linked list.</p>
          </div>
          <div class="op-box"><h4 class="mini-h">C++ console output</h4>${consoleBox(r.console)}</div>
        </div>`;
    },
  },

  // ----------------------------------------------------------------- OP2
  2: {
    async open() {
      const st = store.state;
      content.innerHTML = `
        <div class="op-grid">
          <div class="op-box">
            <h4 class="mini-h">New energy reading <small>menu choice 2</small></h4>
            <form class="form" id="readingForm" novalidate>
              <div class="form-row">
                <div class="field"><label for="rZone">Zone ID</label><select id="rZone">${zoneOptions(101)}<option value="custom">Other ID…</option></select><span class="err" id="rZoneErr"></span></div>
                <div class="field"><label for="rTime">Timestamp</label><input id="rTime" value="${nowStamp()}" maxlength="32" autocomplete="off" /><span class="err" id="rTimeErr"></span></div>
                <div class="field"><label for="rKwh">Reading (kWh)</label><input id="rKwh" type="number" step="any" min="0" inputmode="decimal" placeholder="e.g. 460" /><span class="err" id="rKwhErr"></span></div>
              </div>
              <div class="field" id="rCustomWrap" hidden><label for="rCustom">Zone ID (any number)</label><input id="rCustom" inputmode="numeric" placeholder="e.g. 105" /></div>
              <div class="form-actions"><button class="btn btn--primary" type="submit" id="rSubmit"><i data-lucide="send"></i><span>Send to C++ engine</span></button><span class="tiny" id="rAvg"></span></div>
            </form>
            <div id="rResult" style="margin-top:16px"></div>
          </div>
          <div class="op-box">
            <h4 class="mini-h">Energy log dynamic array <small id="rCap"></small></h4>
            <div class="cells" id="rCells"></div>
            <p class="tiny" style="margin-top:12px">When count reaches capacity, resizeLogs() allocates an array twice the size and copies every entry.</p>
            <h4 class="mini-h">C++ console output</h4><div id="rConsole">${consoleBox("")}</div>
          </div>
        </div>`;
      const showAvg = () => {
        const id = +$("#rZone").value;
        const logs = logsFor(store.state, id);
        const avg = logs.length ? logs.reduce((s, l) => s + l.kWh, 0) / logs.length : 0;
        $("#rAvg").textContent = isNaN(id) ? "" : `Current average ${round(avg)} kWh · a reading above ${round(avg * 1.25)} kWh triggers the spike alert`;
      };
      $("#rZone").addEventListener("change", () => { $("#rCustomWrap").hidden = $("#rZone").value !== "custom"; showAvg(); });
      showAvg();
      cells(st, -1);
      $("#readingForm").addEventListener("submit", submit);
    },
    sync(state) { cells(state, -1); },
  },

  // ----------------------------------------------------------------- OP3
  3: {
    async open(id = 101) {
      content.innerHTML = `
        <div class="op-grid">
          <div class="op-box full">
            <div class="form-row" style="grid-template-columns: minmax(0,320px) auto 1fr; align-items:end">
              <div class="field"><label for="lZone">Zone</label><select id="lZone">${zoneOptions(id)}</select></div>
              <div class="tiny" id="lStats"></div>
            </div>
            <h4 class="mini-h">Readings over time <small>one point per log entry</small></h4>
            <div class="chart-box"><canvas id="lChart" aria-label="Energy readings chart"></canvas><span class="chart-empty" id="lHint" hidden></span></div>
          </div>
          <div class="op-box"><h4 class="mini-h">Log entries <small>Energylog[] in the dynamic array</small></h4><div class="table-wrap" id="lTable"></div>
            <form class="quickadd" id="lAdd" novalidate>
              <div class="field"><label for="lTime">Timestamp</label><input id="lTime" value="${nowStamp()}" maxlength="32" /></div>
              <div class="field"><label for="lKwh">Reading (kWh)</label><input id="lKwh" type="number" min="0" step="any" placeholder="e.g. 220" /></div>
              <button class="btn btn--primary" type="submit"><i data-lucide="plus"></i><span>Add to this zone</span></button>
            </form><p class="tiny" id="lAddMsg"></p></div>
          <div class="op-box"><h4 class="mini-h">C++ console output</h4><div id="lConsole"></div></div>
        </div>`;
      const load = async () => {
        const zid = +$("#lZone").value;
        const r = await run(() => api.logs(zid));
        const logs = logsFor(r.state, zid);
        const z = zoneById(r.state, zid);
        $("#lStats").innerHTML = `<b style="color:var(--ink);font-size:14px">${logs.length}</b> readings · average <b style="color:var(--yellow);font-size:14px">${round(r.average, 2)} kWh</b> (getZoneAverageUsage)`;
        readingsChart($("#lChart"), logs, themeFor(zid).accent, r.average);
        const c = themeFor(zid).accent, avg = r.average || 0;
        $("#lHint").hidden = logs.length > 1;
        $("#lHint").textContent = logs.length === 1 ? "1 reading so far · add more below to draw a trend" : "";
        $("#lTable").innerHTML = logs.length ? `<table class="dtable"><thead><tr><th>Index</th><th>Timestamp</th><th>Usage</th><th>vs average</th></tr></thead><tbody>${logs.map((l, i) => {
          const d = avg ? ((l.kWh - avg) / avg) * 100 : 0;
          return `<tr style="--c:${c}" class="${i === logs.length - 1 && this._fresh === zid ? "is-new" : ""}"><td class="num">[${l.index}]</td><td class="num">${esc(l.timestamp)}</td><td><div style="display:flex;align-items:center;gap:12px">${meter(z ? (l.kWh / z.maxCapacity) * 100 : 0)}<span class="num">${l.kWh} <span class="muted">kWh</span></span></div></td><td class="num" style="color:${d > 25 ? "#facc15" : d < 0 ? "#67e8f9" : "#e9d5ff"}">${d >= 0 ? "+" : ""}${round(d, 1)}%</td></tr>`;
        }).join("")}</tbody></table>` : "<p class='tiny'>No logs recorded for this zone.</p>";
        $("#lConsole").innerHTML = consoleBox(r.console);
        this._fresh = null;
        void z;
      };
      this._load = load;
      $("#lZone").addEventListener("change", load);
      // quick add: the same C++ path as Operation 02, for whichever zone is selected
      $("#lAdd").addEventListener("submit", async (e) => {
        e.preventDefault();
        const zid = +$("#lZone").value, ts = $("#lTime").value.trim(), k = $("#lKwh").value.trim();
        if (!ts || k === "" || isNaN(+k) || +k < 0) { $("#lAddMsg").textContent = "Enter a timestamp and a reading of 0 kWh or more."; return; }
        const r = await run(() => api.addReading(zid, ts, +k));
        $("#lAddMsg").textContent = r.found ? `Stored in C++: ${r.zone.name} now ${round(r.zone.currentLoad)} kW.` : "Zone not found.";
        if (r.spike) hooks.spike?.(r.zone, r.average, +k);
        this._fresh = zid; $("#lKwh").value = ""; $("#lTime").value = nowStamp();
        await load(); window.lucide?.createIcons();
      });
      await load();
    },
    sync(state) { if (this._load) this._load(); },
  },

  // ----------------------------------------------------------------- OP4
  4: {
    async open() {
      content.innerHTML = `
        <div class="op-grid">
          <div class="op-box">
            <h4 class="mini-h">Archive tree <small>BST keyed by zoneID</small></h4>
            <div id="bstViz"></div>
            <div class="ds-legend"><span><i style="border-color:var(--cyan)"></i>visited</span><span><i style="border-color:var(--green)"></i>found</span><span><i style="border-color:var(--purple)"></i>not visited</span></div>
            <p class="tiny" style="margin-top:12px">IDs were inserted 101, 102, 103, 104, so every node hangs to the right: a degenerate BST where a search costs O(n).</p>
          </div>
          <div class="op-box">
            <h4 class="mini-h">Search by ID</h4>
            <form class="form" id="bstForm" novalidate>
              <div class="field"><label for="bstId">Zone ID</label><input id="bstId" inputmode="numeric" value="104" /><span class="err" id="bstErr"></span></div>
              <div class="form-actions"><button class="btn btn--primary" type="submit"><i data-lucide="search"></i><span>Search the BST</span></button></div>
              <div class="form-actions">${store.state.zones.map((z) => `<button type="button" class="btn btn--ghost" data-q="${z.id}">${z.id}</button>`).join("")}<button type="button" class="btn btn--ghost" data-q="999">999</button></div>
            </form>
            <div id="bstResult" style="margin-top:16px"></div>
            <h4 class="mini-h">C++ console output</h4><div id="bstConsole">${consoleBox("")}</div>
          </div>
        </div>`;
      const draw = (st) => drawTree($("#bstViz"), st.bst, { keyFn: (n) => n.zone.id, label: (n) => n.zone.id, sub: (n) => `${round(n.zone.currentLoad)} kW` });
      draw(store.state);
      this._draw = draw;
      const search = async (raw) => {
        const id = Number(raw);
        if (!Number.isInteger(id)) { $("#bstErr").textContent = "Enter a whole-number zone ID."; return; }
        $("#bstErr").textContent = "";
        const r = await run(() => api.searchBST(id));
        draw(r.state);
        await animatePath($("#bstViz"), r.path, { hitKey: r.found ? id : null });
        $("#bstResult").innerHTML = r.found
          ? `<div class="result is-ok"><h4>Found · ${esc(r.result.name)}</h4><p>Load ${round(r.result.currentLoad)} / ${r.result.maxCapacity} kW · ${r.path.length} node${r.path.length > 1 ? "s" : ""} visited (${r.path.join(" → ")})</p></div>`
          : `<div class="result is-bad"><h4>Zone ${id} not in archive</h4><p>Visited ${r.path.join(" → ") || "nothing"} and reached a null child.</p></div>`;
        $("#bstConsole").innerHTML = consoleBox(r.console);
      };
      $("#bstForm").addEventListener("submit", (e) => { e.preventDefault(); search($("#bstId").value); });
      $("#bstForm").addEventListener("click", (e) => { const b = e.target.closest("[data-q]"); if (b) { $("#bstId").value = b.dataset.q; search(b.dataset.q); } });
    },
    sync(state) { this._draw?.(state); },
  },

  // ----------------------------------------------------------------- OP5
  5: {
    async open() {
      content.innerHTML = `
        <div class="op-grid">
          <div class="op-box full">
            <h4 class="mini-h">AVL tree <small>keyed by currentLoad · h = height · b = balance</small></h4>
            <div id="avlViz"></div>
            <div class="ds-legend"><span><i style="border-color:var(--cyan)"></i>visited by range query</span><span><i style="border-color:var(--green)"></i>inside range</span><span><i style="border-color:var(--ink-3);border-style:dashed"></i>older index entry</span></div>
          </div>
          <div class="op-box">
            <h4 class="mini-h">Usage ranking <small>in-order traversal, lowest → highest</small></h4>
            <div class="table-wrap" id="avlRank"></div>
            <p class="tiny" id="avlStaleNote" style="margin-top:12px" hidden>The C++ menu re-inserts a zone into the AVL after each reading without removing the old node, so a zone can appear more than once with its earlier load. The UI shows the AVL exactly as it is.</p>
          </div>
          <div class="op-box">
            <h4 class="mini-h">Range query</h4>
            <form class="form" id="avlForm" novalidate>
              <div class="form-row" style="grid-template-columns:1fr 1fr">
                <div class="field"><label for="avlMin">Min load (kW)</label><input id="avlMin" type="number" step="any" value="150" /><span class="err" id="avlMinErr"></span></div>
                <div class="field"><label for="avlMax">Max load (kW)</label><input id="avlMax" type="number" step="any" value="350" /><span class="err" id="avlMaxErr"></span></div>
              </div>
              <div class="form-actions"><button class="btn btn--primary" type="submit"><i data-lucide="filter"></i><span>Run range search</span></button></div>
            </form>
            <div id="avlResult" style="margin-top:16px"></div>
            <h4 class="mini-h">C++ console output</h4><div id="avlConsole">${consoleBox("")}</div>
          </div>
        </div>`;
      const keyOf = (n) => `${n.zone.id}@${n.zone.currentLoad}`;
      const draw = (st, matches = new Set()) => {
        const live = new Map(st.zones.map((z) => [z.id, z.currentLoad]));
        drawTree($("#avlViz"), st.avl, {
          keyFn: keyOf, label: (n) => n.zone.currentLoad, sub: (n) => `ID ${n.zone.id}`, badge: (n) => `h${n.height} b${n.balance}`,
          cls: (n) => [live.get(n.zone.id) !== n.zone.currentLoad ? "is-stale" : "", matches.has(keyOf(n)) ? "is-match" : ""].join(" "),
        });
        const order = []; (function ino(n) { if (!n) return; ino(n.left); order.push(n); ino(n.right); })(st.avl);
        let stale = false;
        $("#avlRank").innerHTML = `<table class="dtable"><thead><tr><th>#</th><th>Zone</th><th>Load in AVL</th><th>Share of capacity</th><th>Entry</th></tr></thead><tbody>${order.map((n, i) => {
          const isStale = live.get(n.zone.id) !== n.zone.currentLoad; stale ||= isStale;
          const u = util(n.zone);
          return `<tr style="--c:${isStale ? "#64748b" : u >= 80 ? "#facc15" : themeFor(n.zone.id).accent}" class="${matches.has(keyOf(n)) ? "is-match" : ""}"><td class="rank">${String(i + 1).padStart(2, "0")}</td><td>${zoneCell(n.zone)}</td><td class="num">${n.zone.currentLoad} <span class="muted">kW</span></td><td>${meter(u)}</td><td>${isStale ? `<span class="pill is-stale">Older · live ${live.get(n.zone.id)} kW</span>` : '<span class="pill">Live</span>'}</td></tr>`;
        }).join("")}</tbody></table>`;
        $("#avlStaleNote").hidden = !stale;
      };
      draw(store.state);
      this._draw = draw;
      const go = async () => {
        const mn = parseFloat($("#avlMin").value), mx = parseFloat($("#avlMax").value);
        $("#avlMinErr").textContent = isNaN(mn) ? "Enter a number." : "";
        $("#avlMaxErr").textContent = isNaN(mx) ? "Enter a number." : mx < mn ? "Max must be ≥ min." : "";
        if (isNaN(mn) || isNaN(mx) || mx < mn) return;
        const r = await run(() => api.avlRange(mn, mx));
        // matches come from the lines the C++ range query printed
        const printed = [...r.rangeConsole.matchAll(/Zone ID: (\d+) \| Name: (.+?) \| Load: ([\d.eE+-]+) \/ ([\d.eE+-]+) kW/g)].map((m) => ({ id: +m[1], name: m[2], load: +m[3], cap: +m[4] }));
        const matchKeys = new Set(printed.map((p) => `${p.id}@${p.load}`));
        draw(r.state);
        await animatePath($("#avlViz"), r.trace.map((t) => `${t.id}@${t.load}`), { step: 420 });
        draw(r.state, matchKeys);
        $("#avlResult").innerHTML = printed.length
          ? `<div class="result is-ok"><h4>${printed.length} match${printed.length > 1 ? "es" : ""} between ${mn} and ${mx} kW</h4><p>${printed.map((p) => `${esc(p.name)} (${p.load} kW)`).join(" · ")}</p><p class="tiny">${r.trace.length} nodes visited; subtrees outside the range were skipped.</p></div>`
          : `<div class="result is-bad"><h4>No zone between ${mn} and ${mx} kW</h4><p>${r.trace.length} nodes visited.</p></div>`;
        $("#avlConsole").innerHTML = consoleBox(r.console);
      };
      $("#avlForm").addEventListener("submit", (e) => { e.preventDefault(); go(); });
    },
    sync(state) { this._draw?.(state); },
  },

  // ----------------------------------------------------------------- OP6
  6: {
    async open() {
      const r = await run(() => api.heap());
      content.innerHTML = `
        <div class="op-grid">
          <div class="full" id="heapHero"></div>
          <div class="op-box"><h4 class="mini-h">Max-heap <small>parent ≥ children · root = heapArray[0]</small></h4><div id="heapViz"></div></div>
          <div class="op-box">
            <h4 class="mini-h">Heap array <small id="heapCap"></small></h4><div class="cells" id="heapCells"></div>
            <p class="tiny" style="margin-top:12px">Children of index i sit at 2i+1 and 2i+2. A new load calls pushHeap(), which updates the entry in place and runs heapifyUp and heapifyDown.</p>
            <h4 class="mini-h">C++ console output</h4>${consoleBox(r.console)}
          </div>
        </div>`;
      this.sync(r.state);
    },
    sync(st) {
      const p = st.peak, u = util(p), s = statusOf(p);
      const over = u > 100, warn = u >= 80;
      $("#heapHero").innerHTML = `<div class="heap-hero ${over ? "is-over" : ""}">
        <div><p class="tiny"><i data-lucide="${warn ? "triangle-alert" : "gauge"}"></i> ${warn ? "Approaching capacity" : "Highest load zone"} · ${esc(s.label)}</p><h3>${esc(p.name)}</h3><p class="tiny">Zone ID ${p.id}</p></div>
        <dl class="kv"><div><dt>Current load</dt><dd><b>${round(p.currentLoad)}</b> kW</dd></div><div><dt>Max capacity</dt><dd><b>${p.maxCapacity}</b> kW</dd></div><div><dt>Utilisation</dt><dd><b>${round(u)}</b>%</dd></div><div><dt>Remaining</dt><dd><b>${round(p.maxCapacity - p.currentLoad)}</b> kW</dd></div></dl></div>`;
      drawHeap($("#heapViz"), st.heap.items);
      $("#heapCap").textContent = `size ${st.heap.size} / capacity ${st.heap.capacity}`;
      $("#heapCells").innerHTML = Array.from({ length: st.heap.capacity }, (_, i) => { const z = st.heap.items[i]; return z ? `<div class="cell ${i === 0 ? "is-hot" : ""}"><b>[${i}]</b>${z.id} · ${round(z.currentLoad)}</div>` : `<div class="cell is-empty"><b>[${i}]</b>—</div>`; }).join("");
      window.lucide?.createIcons();
      if (warn && window.gsap) gsap.fromTo("#heapHero .heap-hero", { boxShadow: "0 0 0 rgba(255,214,0,0)" }, { boxShadow: "0 0 40px rgba(255,214,0,.35)", duration: 0.6, yoyo: true, repeat: 3 });
    },
  },

  // ----------------------------------------------------------------- OP7
  7: {
    async open() {
      const r = await run(() => api.graph());
      content.innerHTML = `
        <div class="op-grid">
          <div class="op-box full" style="padding:0;border:0;background:none">
            <div class="net3d" id="netHost"></div>
            <p class="tiny" style="margin-top:8px"><i data-lucide="mouse-pointer-click"></i> Click a power line, or pick one from the adjacency list. Thicker lines carry more capacity; purple means higher loss.</p>
          </div>
          <div class="op-box"><h4 class="mini-h">Adjacency list <small>Edgenode linked lists, head first</small></h4><div class="table-wrap" id="adj"></div></div>
          <div class="op-box"><h4 class="mini-h">Line inspector</h4><div id="edgeInfo"><p class="tiny">No line selected.</p></div><h4 class="mini-h">C++ console output</h4>${consoleBox(r.console)}</div>
        </div>`;
      const st = r.state;
      const maxCap = Math.max(...st.graph.vertices.flatMap((v) => v.edges.map((e) => e.lineCapacity)), 1);
      $("#adj").innerHTML = `<table class="dtable"><thead><tr><th>Vertex</th><th>Edgenode → dest</th><th>Line capacity</th><th>Loss</th></tr></thead><tbody>${st.graph.vertices.flatMap((v) => v.edges.map((e, k) => {
        const d = zoneById(st, e.dest);
        return `<tr style="--c:${themeFor(v.zone.id).accent};cursor:pointer" data-a="${v.zone.id}" data-b="${e.dest}"><td>${k === 0 ? zoneCell(v.zone) : '<span class="muted">↳ next</span>'}</td><td class="num">→ ${e.dest} <span class="muted">${d ? esc(d.name) : ""}</span></td><td><div style="display:flex;align-items:center;gap:10px">${meter((e.lineCapacity / maxCap) * 100)}<span class="num">${e.lineCapacity} kW</span></div></td><td class="num" style="color:${e.transmissionLoss > 3 ? "#c084fc" : "#67e8f9"}">${e.transmissionLoss}%</td></tr>`;
      })).join("")}</tbody></table>`;
      const info = (e) => {
        const A = zoneById(st, e.a), B = zoneById(st, e.b);
        $("#edgeInfo").innerHTML = `<div class="result is-ok"><h4>${esc(A.name)} ↔ ${esc(B.name)}</h4>
          <dl class="kv" style="margin:8px 0 0"><div><dt>Line capacity</dt><dd><b>${e.lineCapacity}</b> kW</dd></div><div><dt>Transmission loss</dt><dd><b>${e.transmissionLoss}</b>%</dd></div>
          <div><dt>Delivered per 100 kW</dt><dd><b>${round(100 * (1 - e.transmissionLoss / 100), 1)}</b> kW</dd></div><div><dt>Stored as</dt><dd>2 Edgenodes (undirected)</dd></div></dl></div>`;
        document.querySelectorAll("#adj tr[data-a]").forEach((b) => b.classList.toggle("is-match", (+b.dataset.a === e.a && +b.dataset.b === e.b) || (+b.dataset.a === e.b && +b.dataset.b === e.a)));
      };
      requestAnimationFrame(() => {
        const net = createNetwork($("#netHost"), st, info);
        cleanup = () => net.dispose();
        $("#adj").addEventListener("click", (ev) => { const b = ev.target.closest("tr[data-a]"); if (b) net.select(+b.dataset.a, +b.dataset.b); });
      });
    },
  },
};

// ------------------------------------------------------------------ OP2 helpers
function cells(st, newIndex) {
  const box = $("#rCells"); if (!box) return;
  $("#rCap").textContent = `count ${st.logs.count} / capacity ${st.logs.capacity}`;
  box.innerHTML = Array.from({ length: st.logs.capacity }, (_, i) => {
    const l = st.logs.items[i];
    return l ? `<div class="cell ${i === newIndex ? "is-new" : ""}"><b>[${i}] zone ${l.zoneID}</b>${l.kWh} kWh</div>` : `<div class="cell is-empty"><b>[${i}]</b>—</div>`;
  }).join("");
}

async function submit(e) {
  e.preventDefault();
  const sel = $("#rZone").value;
  const rawId = sel === "custom" ? $("#rCustom").value.trim() : sel;
  const ts = $("#rTime").value.trim(), kwhRaw = $("#rKwh").value.trim();
  const errs = { rZoneErr: "", rTimeErr: "", rKwhErr: "" };
  if (!/^-?\d+$/.test(rawId)) errs.rZoneErr = "Zone ID must be a whole number.";
  if (!ts) errs.rTimeErr = "Enter a timestamp, e.g. 10:00 AM.";
  if (kwhRaw === "" || isNaN(+kwhRaw)) errs.rKwhErr = "Enter the reading in kWh.";
  else if (+kwhRaw < 0) errs.rKwhErr = "A reading cannot be negative.";
  Object.entries(errs).forEach(([k, v]) => { $("#" + k).textContent = v; $("#" + k).closest(".field").classList.toggle("has-err", !!v); });
  if (Object.values(errs).some(Boolean)) return;

  const btn = $("#rSubmit"); btn.disabled = true;
  const prevCap = store.state.logs.capacity;
  try {
    const r = await run(() => api.addReading(+rawId, ts, +kwhRaw));
    $("#rConsole").innerHTML = consoleBox(r.console);
    if (!r.found) {
      $("#rZoneErr").textContent = `C++ lookup: zone ${rawId} is not in the hash table.`;
      $("#rResult").innerHTML = `<div class="result is-bad"><h4>Zone ID not found</h4><p>Gridstorage::findZone(${esc(rawId)}) returned nullptr, so nothing was logged.</p></div>`;
      return;
    }
    const z = r.zone;
    const resized = r.state.logs.capacity !== prevCap;
    cells(r.state, r.state.logs.count - 1);
    $("#rResult").innerHTML = `
      <div class="result ${r.spike ? "is-warn" : "is-ok"}">
        <h4>${r.spike ? "Spike detected · reading stored" : "Reading recorded successfully"}</h4>
        <p>${esc(z.name)}: ${round(r.previousLoad)} → <b>${round(z.currentLoad)} kW</b> (${round(util(z))}% of ${z.maxCapacity} kW). Previous average ${round(r.average, 2)} kWh.</p>
        <p class="tiny">Updated in C++: Dynamic Array log · Hash Table load · BST record · AVL index · Graph vertex · Max-Heap${resized ? ` · <b style="color:var(--green)">resizeLogs(): capacity ${prevCap} → ${r.state.logs.capacity}</b>` : ""}</p>
      </div>`;
    if (window.gsap) gsap.fromTo("#rResult .result", { scale: 0.96, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: "back.out(2)" });
    $("#rKwh").value = ""; $("#rTime").value = nowStamp();
    if (r.spike) hooks.spike?.(z, r.average, +kwhRaw);
    else { sound.click(); toast(`Reading stored for ${z.name}.`, "ok"); }
  } catch (err) {
    $("#rResult").innerHTML = `<div class="result is-bad"><h4>Not sent</h4><p>${esc(err.message)}</p></div>`;
  } finally { btn.disabled = false; }
}
