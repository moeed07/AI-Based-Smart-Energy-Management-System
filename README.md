# EnergyMind — Smart Energy Management System

A DSA semester project: a C++ engine (Hash Table, Dynamic Array, BST, AVL Tree, Max-Heap, Weighted Graph) with a cinematic 3D web interface on top.

```
Browser (HTML/CSS/JS, Three.js, GSAP, Chart.js)
        │  fetch /api/...  (JSON)
        ▼
server/app.py  (Flask integration layer — holds no grid data)
        │  one long-running process, stdin/stdout, one JSON line per request
        ▼
bridge/build/EnergyBridge.exe
        └─ links the ORIGINAL Gridstorage.cpp, Usageanalytics.cpp, Loadoptimizer.cpp
           and main.cpp (for loadInitialGrid), and calls the original functions
```

## Run it

Requirements: Windows with Visual Studio (C++ workload; the project already builds with `cl.exe`) and Python 3.

**One click:** double-click `run.bat`. It builds the bridge the first time, installs Flask if missing, starts the server and opens http://127.0.0.1:5000.

**Step by step:**

```powershell
python -m pip install flask
.\bridge\build.bat
python server\app.py
```

Then open http://127.0.0.1:5000. Stop with `Ctrl+C`.

The original console program still builds and runs exactly as before (VS Code task "Build Complete DSA Project", output in `output\main.exe`).

## What changed in the C++ code

Only one line was added to each of `Gridstorage.h`, `Usageanalytics.h` and `Loadoptimizer.h`:

```cpp
friend class EnergyBridge; // read-only access for the web integration layer
```

This lets `bridge/EnergyBridge.cpp` read the internal arrays and nodes so the website can draw the real trees, heap, hash buckets and adjacency lists. No algorithm or menu logic was changed. Copies of the three headers from before the change are in `_original_backup/`.

`main.cpp` is compiled a second time for the bridge with `/Dmain=energymind_console_main`, so `loadInitialGrid()` is reused unchanged. Menu choice 2 (add reading) is a block inside `main()`, so the bridge repeats those exact calls in the same order: `getZoneAverageUsage → addEnergyLog → archiveZoneBST → indexZoneAVL → updateVertexLoad`, then the same `avg * 1.25` spike test.

## The eight operations

| # | Menu item | Structure | C++ called | Web view |
|---|---|---|---|---|
| 1 | Display All Grid Zones | Hash Table | `displayAllZones()` | zone table, 31-bucket table with chains |
| 2 | Add Energy Reading & Detect Spike | Dynamic Array | `addEnergyLog()` + BST/AVL/Graph/Heap updates | form, array cells (shows resize), spike alert |
| 3 | View Energy Logs | Dynamic Array | `displayLogsByZone()`, `getZoneAverageUsage()` | line chart, entries, count, average |
| 4 | Search Archived Zone | BST | `findArchivedZone()` | animated traversal on the real BST |
| 5 | Usage Ranking & Range Query | AVL Tree | `displaySortedUsageAVL()`, `searchUsageRange()` | AVL drawing with height/balance, ranking, range trace |
| 6 | Highest Load Zone | Max-Heap | `displayTopLoadZones()` | heap tree + array, root highlighted |
| 7 | Power Grid Connections | Weighted Graph | `displayGridTopology()` | interactive 3D network, adjacency list, line inspector |
| 8 | AI Load Distribution | Graph + Max-Heap | `peekMaxLoad()` + `recommendLoadDistribution()` | VOLT assistant sequence and holographic panel |

Every operation panel also shows the text the C++ function printed ("C++ console output").

## API

| Method | Path | C++ |
|---|---|---|
| GET | `/api/state` | full snapshot of every structure |
| GET | `/api/ops/1` | op 1 |
| POST | `/api/ops/2` `{zoneId, timestamp, kwh}` | op 2 |
| GET | `/api/ops/3/<id>` | op 3 |
| GET | `/api/ops/4/<id>` | op 4 |
| GET | `/api/ops/5?min=&max=` | op 5 |
| GET | `/api/ops/6` | op 6 |
| GET | `/api/ops/7` | op 7 |
| GET | `/api/ops/8` | op 8 (plus the printed recommendation parsed into fields) |
| POST | `/api/reset` | rebuild with `loadInitialGrid()` |

## Demo mode

If the page cannot reach the API (for example it is opened from another static server), it switches to **Demo mode**: the nav pill turns yellow, a notice appears, and every console box is labelled "DEMO MODE — JavaScript mirror of the C++ logic, not the C++ engine". `frontend/js/demo-engine.js` is a line-by-line JavaScript copy of the C++ logic kept only for this case. With the server running, demo mode is never used.

## Frontend files

```
frontend/
  index.html
  css/style.css, animations.css, responsive.css
  js/main.js          boot, smooth scroll, nav
  js/api.js           API client, shared state store, derived values
  js/demo-engine.js   offline fallback (clearly labelled)
  js/intro.js         cinematic opening
  js/scenes.js        3D global energy grid
  js/zones.js         procedural Industrial / Residential / Commercial / University models
  js/dashboard.js     Energy Intelligence Center + zone information centre
  js/operations.js    the eight operations
  js/structures.js    SVG trees and heap
  js/network3d.js     3D graph for operation 7
  js/ai-assistant.js  VOLT
  js/holo-room.js     hologram control room behind the intelligence center
  js/choreography.js  every scroll-linked and reveal animation (GSAP ScrollTrigger + Lenis)
  js/charts.js, sound.js, ui.js, team.js
```

**Team:** Abdul Moeed and Abdul Rafay. Edit roles or add photos in `frontend/js/team.js`.

Libraries load from the jsDelivr CDN (Three.js 0.170, GSAP 3.12, Lenis, Chart.js 4, Lucide), so the first load needs internet.

## Known limitations

- **Readings live in memory.** The C++ program never saved to disk, so restarting the server resets to the initial grid (as restarting `main.exe` does).
- **AVL keeps older entries.** The original menu re-inserts a zone into the AVL after each reading without deleting its old node (the tree is keyed by load). The site shows the AVL as it really is and marks those older entries.
- **Recommendations are not applied.** `recommendLoadDistribution()` only prints advice; neither the C++ nor the website moves load between zones.
- **"AI" is algorithmic.** VOLT presents the C++ rule (80% trigger, 75% safe level, 80% neighbour ceiling, lowest-loss line). Its sentences are templates filled with those values; no trained model is involved.
- **Recommendation fields are parsed from printed text**, because `recommendLoadDistribution()` returns `void`. If that function's output wording changes, update `parse_recommendation()` in `server/app.py`.
- **Timestamps may contain spaces** in the web form ("10:00 AM"), which the console's `cin >> time` could not read.
- Sound is synthesised in the browser and off by default (speaker button in the nav).

## Round 3: hero layers, photos and offline use

- **Hero images** come from `references/` (your Gemini images). After changing them, run
  `python tools/prepare_hero_layers.py`. It crops everything to the same 16:9 frame, keys out the green,
  removes the sky above the city and clears the side glass panels, then writes `frontend/assets/hero/*.webp`.
  If a generated layer is missing, the page falls back to the `*-placeholder.webp` stock layers.
- **District photos** are free Unsplash photos; credits are in `frontend/assets/photos/CREDITS.md`.
- **Offline**: all libraries (Three.js, GSAP, Lenis, Chart.js, Lucide) and fonts (Instrument Serif, Geist,
  Geist Mono) live in `frontend/vendor/`, so the site needs no internet.
- New files: `js/hero.js` (layered intro), `js/lightning.js` (lightning on every logo), `js/scenes.js`
  (photo-wall districts), `js/control-room.js` (3D control room), `css/premium.css`, `css/hero.css`.

## Control Room page

`frontend/control-room.html` (link: **Control Room** in the main nav) is a floating glass console: zone tabs, live topology, a load dial, VOLT balance, a peak monitor and a power-line player. It uses the same `js/api.js`, so with the server running it talks to the C++ engine: dragging the dial logs a reading (Operation 02), the peak monitor reads the Max-Heap root (Operation 06), and VOLT runs Operation 08. The breaker and throttle are visual only.
