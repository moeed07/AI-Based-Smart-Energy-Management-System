# EnergyMind — Smart Energy Management System

A DSA semester project: a C++ engine built on six custom data structures (Hash Table, Dynamic Array, BST, AVL Tree, Max-Heap, Weighted Graph) with a cinematic 3D web interface on top.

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

## Requirements

- Windows
- Python 3 (Flask is installed automatically by `run.bat`)
- One C++ compiler: **MinGW-w64 (g++)** or **Visual Studio / Build Tools (cl.exe)**. `bridge/build.bat` uses g++ if found, otherwise Visual Studio.

No internet is needed: all libraries and fonts are stored in `frontend/vendor/`.

## Run it

**One click:** double-click `run.bat`. It builds the C++ bridge the first time, installs Flask if missing, starts the server and opens the site.

**Step by step (PowerShell, from the project folder):**

```
python -m pip install flask
.\bridge\build.bat
python server\app.py
```

Then open **http://127.0.0.1:8080** (same address on every PC; it only works on the machine running the server). Stop with `Ctrl+C`.

To use another port: `run.bat 9000`, then open `http://127.0.0.1:9000`.

The original console program is unchanged. Build and run `main.cpp` as before.

## Troubleshooting

| Problem | Fix |
|---|---|
| Yellow **Demo mode** label, data not from C++ | The bridge did not build. Run `.\bridge\build.bat` and read the error. |
| `cannot access private member` while building | `Gridstorage.h`, `Usageanalytics.h` and `Loadoptimizer.h` each need `friend class EnergyBridge;` as the first line inside the class. |
| `No C++ compiler found` | Install MinGW-w64 (g++) or Visual Studio Build Tools, then open a new terminal. |
| Page opens unstyled or empty | `frontend/vendor/` or `frontend/control-room.html` is missing. Make sure both are committed. |
| Port already in use | Run `run.bat 9000` (any free port). |

## What changed in the C++ code

Only one line was added to each of `Gridstorage.h`, `Usageanalytics.h` and `Loadoptimizer.h`:

```cpp
friend class EnergyBridge; // read-only access for the web integration layer
```

This lets `bridge/EnergyBridge.cpp` read the internal arrays and nodes so the website can draw the real trees, heap, hash buckets and adjacency lists. No algorithm or menu logic was changed.

`main.cpp` is compiled a second time for the bridge with `-Dmain=energymind_console_main`, so `loadInitialGrid()` is reused unchanged. Menu choice 2 (add reading) is a block inside `main()`, so the bridge repeats those exact calls in the same order: `getZoneAverageUsage → addEnergyLog → archiveZoneBST → indexZoneAVL → updateVertexLoad`, then the same `avg * 1.25` spike test.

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

If the page cannot reach the API (for example it is opened from another static server), it switches to **Demo mode**: the nav pill turns yellow, a notice appears, and every console box is labelled "DEMO MODE — JavaScript mirror of the C++ logic, not the C++ engine". `frontend/js/demo-engine.js` is a JavaScript copy of the C++ logic kept only for this case. With the server running, demo mode is never used.

## Frontend files

```
frontend/
  index.html
  control-room.html   embedded 3D control room page
  css/                style, animations, responsive, premium, hero, bold
  js/main.js          boot, smooth scroll, nav
  js/api.js           API client, shared state store, derived values
  js/demo-engine.js   offline fallback (clearly labelled)
  js/intro.js, hero.js, lightning.js   cinematic opening
  js/scenes.js        3D global energy grid
  js/zones.js, zone-viewer.js   zone models and zone viewer
  js/dashboard.js     Energy Intelligence Center + zone information centre
  js/operations.js    the eight operations
  js/structures.js    SVG trees and heap
  js/network3d.js     3D graph for operation 7
  js/ai-assistant.js  VOLT
  js/holo-room.js, control-room.js   control room scenes
  js/choreography.js, motion.js   scroll-linked animation (GSAP ScrollTrigger + Lenis)
  js/charts.js, sound.js, ui.js, team.js
  assets/             hero layers, district photos (credits in assets/photos/CREDITS.md), team photos
  vendor/             Three.js, GSAP, Lenis, Chart.js, Lucide and fonts (offline)
bridge/               EnergyBridge.cpp + build.bat
server/               app.py (Flask)
```

**Team:** Abdul Moeed and Abdul Rafay. Edit roles or photos in `frontend/js/team.js`.

## Control Room page

`frontend/control-room.html` (link: **Control Room** in the main nav) is a floating glass console: zone tabs, live topology, a load dial, VOLT balance, a peak monitor and a power-line player. It uses the same `js/api.js`, so with the server running it talks to the C++ engine: dragging the dial logs a reading (Operation 02), the peak monitor reads the Max-Heap root (Operation 06), and VOLT runs Operation 08. The breaker and throttle are visual only.

## Known limitations

- **Readings live in memory.** The C++ program never saved to disk, so restarting the server resets to the initial grid (as restarting `main.exe` does).
- **AVL keeps older entries.** The original menu re-inserts a zone into the AVL after each reading without deleting its old node (the tree is keyed by load). The site shows the AVL as it really is and marks those older entries.
- **Recommendations are not applied.** `recommendLoadDistribution()` only prints advice; neither the C++ nor the website moves load between zones.
- **"AI" is algorithmic.** VOLT presents the C++ rule (80% trigger, 75% safe level, 80% neighbour ceiling, lowest-loss line). Its sentences are templates filled with those values; no trained model is involved.
- **Recommendation fields are parsed from printed text**, because `recommendLoadDistribution()` returns `void`. If that function's output wording changes, update `parse_recommendation()` in `server/app.py`.
- **Timestamps may contain spaces** in the web form ("10:00 AM"), which the console's `cin >> time` could not read.
- Sound is synthesised in the browser and off by default (speaker button in the nav).
