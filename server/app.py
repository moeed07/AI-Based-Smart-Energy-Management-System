"""
EnergyMind integration layer (Flask).

Browser  --HTTP/JSON-->  this server  --stdin/stdout-->  bridge/build/EnergyBridge.exe
                                                          (original C++ DSA classes)

The C++ engine runs as one long-lived process, so every reading you add lives in
the real Hash Table / Dynamic Array / BST / AVL / Max-Heap / Graph until the
server stops or /api/reset is called. This file holds no grid data of its own.
"""
import json
import os
import re
import subprocess
import sys
import threading

from flask import Flask, jsonify, request, send_from_directory

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND = os.path.join(ROOT, "frontend")
EXE = os.path.join(ROOT, "bridge", "build", "EnergyBridge.exe" if os.name == "nt" else "EnergyBridge")


class Engine:
    """Owns the C++ bridge process. One request at a time (the console app was single-user too)."""

    def __init__(self, exe):
        self.exe = exe
        self.lock = threading.Lock()
        self.proc = None

    def _start(self):
        if not os.path.exists(self.exe):
            raise RuntimeError(
                f"C++ engine not built: {self.exe} is missing. Run bridge\\build.bat first."
            )
        self.proc = subprocess.Popen(
            [self.exe],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            encoding="utf-8",
            bufsize=1,
        )
        hello = json.loads(self.proc.stdout.readline())
        if hello.get("op") != "READY":
            raise RuntimeError("C++ engine did not start correctly")

    def call(self, *args):
        line = "\t".join(str(a).replace("\t", " ").replace("\n", " ") for a in args)
        with self.lock:
            if self.proc is None or self.proc.poll() is not None:
                self._start()
            self.proc.stdin.write(line + "\n")
            self.proc.stdin.flush()
            raw = self.proc.stdout.readline()
            if not raw:
                self.proc = None
                raise RuntimeError("C++ engine stopped unexpectedly")
            return json.loads(raw)


engine = Engine(EXE)
app = Flask(__name__, static_folder=None)


def parse_recommendation(console):
    """Reads the lines printed by Loadoptimizer::recommendLoadDistribution()."""
    r = {"status": "unknown"}
    m = re.search(r"Target Zone: (.+?) \(Usage: ([\d.eE+-]+)%\)", console)
    if m:
        r["targetName"] = m.group(1)
        r["usagePercent"] = float(m.group(2))
    if "Status: Normal" in console:
        r["status"] = "normal"
    m = re.search(r"Overload detected \(([\d.eE+-]+) kW above safe threshold\)", console)
    if m:
        r["status"] = "shift"
        r["excessLoad"] = float(m.group(1))
    m = re.search(
        r"AI Recommendation: Shift ([\d.eE+-]+) kW to (.+?) \(ID: (\d+)\) with ([\d.eE+-]+)% line loss", console
    )
    if m:
        r["transferAmount"] = float(m.group(1))
        r["receiverName"] = m.group(2)
        r["receiverId"] = int(m.group(3))
        r["transmissionLoss"] = float(m.group(4))
    if "no connected neighbor has spare capacity" in console:
        r["status"] = "no-capacity"
    if "Zone not found in grid network" in console:
        r["status"] = "not-found"
    return r


def reply(data, status=200):
    data["source"] = "cpp"
    return jsonify(data), status


def guarded(fn):
    def wrapper(*a, **kw):
        try:
            return fn(*a, **kw)
        except RuntimeError as e:
            return jsonify({"ok": False, "error": str(e), "source": "server"}), 503

    wrapper.__name__ = fn.__name__
    return wrapper


@app.get("/api/health")
@guarded
def health():
    d = engine.call("STATE")
    return reply({"ok": True, "engine": "EnergyMind C++ DSA engine", "zones": len(d["state"]["zones"])})


@app.get("/api/state")
@guarded
def state():
    return reply(engine.call("STATE"))


@app.get("/api/ops/1")
@guarded
def op1():
    return reply(engine.call("OP1"))


@app.post("/api/ops/2")
@guarded
def op2():
    body = request.get_json(silent=True) or {}
    try:
        zone_id = int(body.get("zoneId"))
        kwh = float(body.get("kwh"))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "error": "Zone ID must be a whole number and kWh a number."}), 400
    ts = str(body.get("timestamp", "")).strip()
    if not ts:
        return jsonify({"ok": False, "error": "Timestamp is required."}), 400
    if kwh < 0:
        return jsonify({"ok": False, "error": "kWh cannot be negative."}), 400
    return reply(engine.call("OP2", zone_id, ts[:32], kwh))


@app.get("/api/ops/3/<int:zone_id>")
@guarded
def op3(zone_id):
    return reply(engine.call("OP3", zone_id))


@app.get("/api/ops/4/<int:zone_id>")
@guarded
def op4(zone_id):
    return reply(engine.call("OP4", zone_id))


@app.get("/api/ops/5")
@guarded
def op5():
    try:
        mn = float(request.args.get("min", 0))
        mx = float(request.args.get("max", 1e9))
    except ValueError:
        return jsonify({"ok": False, "error": "Min and max must be numbers."}), 400
    return reply(engine.call("OP5", mn, mx))


@app.get("/api/ops/6")
@guarded
def op6():
    return reply(engine.call("OP6"))


@app.get("/api/ops/7")
@guarded
def op7():
    return reply(engine.call("OP7"))


@app.get("/api/ops/8")
@guarded
def op8():
    d = engine.call("OP8")
    d["recommendation"] = parse_recommendation(d.get("console", ""))
    return reply(d)


@app.post("/api/reset")
@guarded
def reset():
    return reply(engine.call("RESET"))


@app.get("/")
def index():
    return send_from_directory(FRONTEND, "index.html")


@app.get("/<path:path>")
def static_files(path):
    return send_from_directory(FRONTEND, path)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    print(f"\n  EnergyMind running at http://127.0.0.1:{port}\n  C++ engine: {EXE}\n")
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
