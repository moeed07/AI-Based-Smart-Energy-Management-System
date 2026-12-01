// =====================================================================
// main.js — boots EnergyMind: connection, smooth scroll, navigation,
// intro, 3D grid, dashboard, operations and VOLT.
// =====================================================================
import { api, store, onMode } from "./api.js";
import { initHero } from "./hero.js";
import { initLightning } from "./lightning.js";
import { GridScene } from "./scenes.js";
import { initDashboard, initZonePanel } from "./dashboard.js";
import { initOperations, closeOp } from "./operations.js";
import { Volt } from "./ai-assistant.js";
import { renderTeam } from "./team.js";
import { sound } from "./sound.js";
import { toast } from "./ui.js";
import { initChoreography } from "./choreography.js";
import { initMotion } from "./motion.js";
import { ControlRoom } from "./control-room.js";

const $ = (s) => document.querySelector(s);
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const icons = () => window.lucide?.createIcons({ attrs: { "stroke-width": 1.75 } });

// the cinematic always starts at the intro
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
scrollTo(0, 0);

// ------------------------------------------------------------ smooth scroll
let lenis = null;
if (window.Lenis && !REDUCED) {
  // lerp-based smoothing (frame-rate independent); touch keeps native momentum
  lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: true, syncTouch: false });
  if (window.gsap && window.ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  } else {
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf);
  }
} else if (window.gsap && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

function scrollToId(id) {
  const el = document.querySelector(id); if (!el) return;
  if (lenis) lenis.scrollTo(el, { offset: 0, duration: 1.4 });
  else el.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" });
}

// ------------------------------------------------------------ navigation
const nav = $("#navLinks"), burger = $("#navBurger");
function setMenu(open) {
  nav.classList.toggle("is-open", open);
  burger.setAttribute("aria-expanded", open);
  burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  burger.innerHTML = `<i data-lucide="${open ? "x" : "menu"}"></i>`; icons();
}
burger.addEventListener("click", () => setMenu(!nav.classList.contains("is-open")));
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const id = a.getAttribute("href"); if (id.length < 2) return;
  e.preventDefault(); setMenu(false); scrollToId(id);
});
const indicator = $(".nav__indicator");
const links = [...document.querySelectorAll("[data-nav]")];
function markActive(id) {
  links.forEach((l) => l.classList.toggle("is-active", l.getAttribute("href") === id));
  const a = links.find((l) => l.getAttribute("href") === id);
  if (!a) { indicator.style.opacity = 0; return; }
  indicator.style.opacity = 1; indicator.style.width = a.offsetWidth - 28 + "px"; indicator.style.transform = `translateX(${a.offsetLeft + 14}px)`;
}
const navMap = { team: null, grid: "#grid", control: "#control", intelligence: "#intelligence", operations: "#operations", volt: "#volt" };
const sectionIO = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) markActive(navMap[en.target.id]); }), { rootMargin: "-45% 0px -50% 0px" });
Object.keys(navMap).forEach((id) => sectionIO.observe($("#" + id)));

// nav appears once the intro is left behind
new IntersectionObserver(([e]) => document.body.classList.toggle("is-intro", e.intersectionRatio > 0.35), { threshold: [0, 0.35, 1] }).observe($("#hero"));

// ------------------------------------------------------------ engine status
const pill = $("#enginePill");
onMode((m) => {
  pill.classList.toggle("is-live", m === "cpp");
  pill.classList.toggle("is-demo", m === "demo");
  pill.querySelector(".engine-pill__text").textContent = m === "cpp" ? "C++ engine live" : m === "demo" ? "Demo mode" : "Connecting…";
  pill.title = m === "cpp" ? "Every operation runs in the C++ EnergyBridge process" : m === "demo" ? "The C++ backend is not reachable. Data comes from a JavaScript copy of the logic and is NOT the C++ engine. Start server/app.py to connect." : "";
  $("#footerMode").textContent = m === "cpp" ? "Connected to the C++ DSA engine through Flask." : m === "demo" ? "Demo mode: the C++ backend is offline. Values come from a JavaScript copy of the C++ logic." : "";
  if (m === "demo") toast("Demo mode: the C++ backend is not running. Start server/app.py for live C++ data.", "warn");
});

// ------------------------------------------------------------ spike alert
function spike(zone, avg, kwh) {
  sound.alert();
  $("#spikeMsg").textContent = `${zone.name}: ${kwh} kWh is more than 25% above its average of ${Math.round(avg * 100) / 100} kWh.`;
  const el = $("#spikeAlert"); el.hidden = false;
  clearTimeout(spike.t); spike.t = setTimeout(() => (el.hidden = true), 3400);
}

// ------------------------------------------------------------ boot
async function boot() {
  renderTeam($("#teamGrid"));
  icons();

  initLightning();
  // the opening starts immediately; the C++ connection resolves underneath it
  initHero({ onEnter: () => scrollToId("#team") });
  await api.connect();


  const grid = new GridScene($("#gridCanvas"), $("#gridLabels"));
  store.subscribe((st) => grid.update(st));
  initZonePanel(grid);
  initDashboard();
  new ControlRoom($("#roomCanvas"));

  const volt = new Volt($("#voltCanvas"));
  $("#voltRun").addEventListener("click", () => volt.run());
  $("#voltConsoleBtn").addEventListener("click", (e) => {
    const c = $("#voltConsole"); c.hidden = !c.hidden;
    e.currentTarget.setAttribute("aria-expanded", !c.hidden);
    e.currentTarget.querySelector("span").textContent = c.hidden ? "Show C++ output" : "Hide C++ output";
  });

  initOperations({
    onOpen: () => { lenis?.stop(); document.documentElement.style.overflow = "hidden"; },
    onClose: () => { lenis?.start(); document.documentElement.style.overflow = ""; },
    runVolt: () => { scrollToId("#volt"); setTimeout(() => volt.run(), lenis ? 1300 : 600); },
    spike,
  });

  $("#soundToggle").addEventListener("click", (e) => {
    const on = sound.toggle(); const b = e.currentTarget;
    b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", on ? "Turn sound off" : "Turn sound on");
    b.innerHTML = `<i data-lucide="${on ? "volume-2" : "volume-x"}"></i>`; icons();
  });

  $("#resetBtn").addEventListener("click", async () => {
    if (!confirm("Reload the initial grid? Readings added in this session will be cleared from the C++ engine.")) return;
    closeOp();
    await api.reset();
    toast(store.mode === "cpp" ? "C++ engine reloaded with loadInitialGrid()." : "Demo data reloaded.", "ok");
  });

  icons();
  initChoreography({ grid, reduced: REDUCED });

  // embedded Control Room: wheel over it scrolls the page; data changes refresh both views
  const ctrl = $("#ctrlFrame");
  // the console only animates while it is on screen
  if (ctrl) new IntersectionObserver(([e]) => ctrl.contentWindow?.postMessage({ em: "visible", v: e.isIntersecting }, location.origin), { rootMargin: "100px" }).observe(ctrl);
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.em === "wheel") lenis ? lenis.scrollTo(lenis.targetScroll + e.data.dy * 0.95) : scrollBy(0, e.data.dy);
    if (e.data.em === "changed") api.connect();
  });
  let lastFromFrame = 0;
  store.subscribe(() => { const n = Date.now(); if (n - lastFromFrame > 400 && ctrl?.contentWindow) ctrl.contentWindow.postMessage({ em: "refresh" }, location.origin); });

  initMotion();
}

boot().catch((e) => { console.error(e); toast("EnergyMind failed to start: " + e.message, "bad"); });
