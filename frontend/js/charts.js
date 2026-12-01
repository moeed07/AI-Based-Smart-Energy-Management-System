// charts.js — Chart.js wrappers styled for EnergyMind
const charts = new WeakMap();

function base() {
  const C = window.Chart;
  if (!C || C._emStyled) return;
  C.defaults.color = "rgba(240,236,255,.78)";
  C.defaults.font.family = "'JetBrains Mono', monospace";
  C.defaults.font.size = 12; C.defaults.font.weight = "600";
  C.defaults.borderColor = "rgba(120,180,255,.1)";
  C._emStyled = true;
}

function gradient(ctx, area, hex, solid = false) {
  const g = ctx.createLinearGradient(0, area.top, 0, area.bottom);
  g.addColorStop(0, hex + (solid ? "ee" : "66"));
  g.addColorStop(1, hex + (solid ? "33" : "00"));
  return g;
}

/** Line chart of energy readings (one point per log entry in the dynamic array). */
export function readingsChart(canvas, logs, color = "#00F0FF", average = null) {
  if (!window.Chart) return;
  base();
  const labels = logs.map((l) => l.timestamp);
  const values = logs.map((l) => l.kWh);
  let chart = charts.get(canvas);
  // with only one or two readings a line has nothing to draw, so show glowing bars instead
  const type = values.length < 3 ? "bar" : "line";
  if (chart && chart.config.type !== type) { chart.destroy(); chart = null; }
  const avgSet = average != null ? [{ type: "line", label: "Average (C++ getZoneAverageUsage)", data: labels.map(() => average), borderColor: "rgba(255,214,0,.85)", borderDash: [6, 5], pointRadius: 0, borderWidth: 2, fill: false }] : [];
  const main = type === "bar"
    ? { label: "kWh", data: values, backgroundColor: (c) => (c.chart.chartArea ? gradient(c.chart.ctx, c.chart.chartArea, color, true) : color), borderColor: color, borderWidth: 2, borderRadius: 10, maxBarThickness: 90 }
    : {
      label: "kWh", data: values, borderColor: color, borderWidth: 3, tension: 0.35, pointRadius: 5, pointHoverRadius: 8,
      pointBackgroundColor: "#0b0720", pointBorderColor: color, pointBorderWidth: 2.5,
      fill: true, backgroundColor: (c) => (c.chart.chartArea ? gradient(c.chart.ctx, c.chart.chartArea, color) : color + "33"),
    };
  const data = { labels, datasets: [main, ...avgSet] };
  if (chart) { chart.data = data; chart.update(); return chart; }
  chart = new window.Chart(canvas, {
    type, data,
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 900, easing: "easeOutQuart" },
      plugins: { legend: { display: average != null, labels: { boxWidth: 10 } }, tooltip: { backgroundColor: "#06152B", borderColor: color, borderWidth: 1, callbacks: { label: (c) => ` ${c.parsed.y} kWh` } } },
      scales: { y: { beginAtZero: true, grid: { color: "rgba(120,180,255,.08)" } }, x: { grid: { display: false } } },
    },
  });
  charts.set(canvas, chart);
  return chart;
}

/** Grouped bars: current load vs max capacity per zone. */
export function loadBars(canvas, zones, colors) {
  if (!window.Chart) return;
  base();
  let chart = charts.get(canvas);
  const data = {
    labels: zones.map((z) => z.name),
    datasets: [
      { label: "Current load (kW)", data: zones.map((z) => z.currentLoad), backgroundColor: zones.map((z) => colors(z.id) + "cc"), borderColor: zones.map((z) => colors(z.id)), borderWidth: 1, borderRadius: 3, barPercentage: 0.6 },
      { label: "Max capacity (kW)", data: zones.map((z) => z.maxCapacity), backgroundColor: "rgba(120,180,255,.1)", borderColor: "rgba(120,180,255,.35)", borderWidth: 1, borderRadius: 3, barPercentage: 0.6 },
    ],
  };
  if (chart) { chart.data = data; chart.update(); return chart; }
  chart = new window.Chart(canvas, {
    type: "bar", data,
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 1100 },
      plugins: { legend: { labels: { boxWidth: 10 } }, tooltip: { backgroundColor: "#06152B" } },
      scales: { y: { beginAtZero: true, grid: { color: "rgba(120,180,255,.08)" } }, x: { grid: { display: false } } },
    },
  });
  charts.set(canvas, chart);
  return chart;
}
