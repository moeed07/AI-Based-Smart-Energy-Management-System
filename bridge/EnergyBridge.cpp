// ============================================================================
// EnergyBridge.cpp  —  web integration layer for EnergyMind
// ----------------------------------------------------------------------------
// This program does NOT reimplement any data structure. It links the original
// Gridstorage.cpp, Usageanalytics.cpp, Loadoptimizer.cpp and main.cpp (whose
// main() is renamed at compile time, see build.bat) and drives the very same
// objects the console menu uses.
//
// Protocol (one request per line on stdin, one JSON object per line on stdout):
//   STATE                      full snapshot of every structure
//   OP1                        Display All Grid Zones (Hash Table)
//   OP2 <id> <time> <kwh>      Add New Energy Reading & Detect Spike (Dynamic Array)
//   OP3 <id>                   View Energy Logs for a Zone (Dynamic Array)
//   OP4 <id>                   Search Archived Zone by ID (BST)
//   OP5 <min> <max>            View Usage Ranking & Range Query (AVL Tree)
//   OP6                        View Highest Load Zone (Max-Heap)
//   OP7                        View Power Grid Connections (Weighted Graph)
//   OP8                        Run AI Load Distribution Recommendation (Graph + Heap)
//   RESET                      rebuild the initial grid from loadInitialGrid()
// Arguments are separated by TAB characters.
//
// Every console line the original functions print is captured and returned in
// the "console" field, so the web UI shows the C++ engine's own output.
// The "friend class EnergyBridge" line in each header only lets this file READ
// the internal arrays / nodes so the UI can draw the real trees, heap and graph.
// ============================================================================
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include <cstdio>
#include <cstdlib>
#include "../Gridmodel.h"
#include "../Gridstorage.h"
#include "../Usageanalytics.h"
#include "../Loadoptimizer.h"
using namespace std;

// Defined in the original main.cpp (unchanged).
void loadInitialGrid(Gridstorage& storage, Usageanalytics& analytics, Loadoptimizer& optimizer);

// ---------------------------------------------------------------- JSON helpers
static string esc(const string& s)
{
    string o;
    for (char c : s)
    {
        switch (c)
        {
        case '"': o += "\\\""; break;
        case '\\': o += "\\\\"; break;
        case '\n': o += "\\n"; break;
        case '\r': break;
        case '\t': o += "\\t"; break;
        default:
            if ((unsigned char)c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); o += b; }
            else o += c;
        }
    }
    return o;
}
static string str(const string& s) { return "\"" + esc(s) + "\""; }
static string num(double d) { char b[64]; snprintf(b, sizeof b, "%.10g", d); return b; }
static string num(int i) { return to_string(i); }
static string boolean(bool b) { return b ? "true" : "false"; }

static string zoneJson(const Gridzone& z)
{
    return "{\"id\":" + num(z.zoneID) + ",\"name\":" + str(z.zoneName) +
           ",\"currentLoad\":" + num(z.currentLoad) + ",\"maxCapacity\":" + num(z.maxCapacity) + "}";
}

// Captures everything the original code prints to cout while f() runs.
template <typename F>
static string capture(F f)
{
    stringstream buf;
    streambuf* old = cout.rdbuf(buf.rdbuf());
    f();
    cout.rdbuf(old);
    return buf.str();
}

// ------------------------------------------------------------------ the bridge
class EnergyBridge
{
public:
    Gridstorage* storage = nullptr;
    Usageanalytics* analytics = nullptr;
    Loadoptimizer* optimizer = nullptr;

    EnergyBridge() { reset(); }
    ~EnergyBridge() { destroy(); }

    void destroy()
    {
        delete storage; delete analytics; delete optimizer;
        storage = nullptr; analytics = nullptr; optimizer = nullptr;
    }
    void reset()
    {
        destroy();
        storage = new Gridstorage();
        analytics = new Usageanalytics();
        optimizer = new Loadoptimizer();
        capture([&] { loadInitialGrid(*storage, *analytics, *optimizer); });
    }

    // ---- read-only views of the internal structures --------------------------
    string hashTableJson() const
    {
        // walks zoneTable[] bucket by bucket exactly like displayAllZones()
        string zones = "[", buckets = "[";
        bool firstZ = true, firstB = true;
        for (int i = 0; i < Gridstorage::TABLE_SIZE; i++)
        {
            Hashnode* cur = storage->zoneTable[i];
            if (!cur) continue;
            if (!firstB) buckets += ",";
            firstB = false;
            buckets += "{\"index\":" + num(i) + ",\"chain\":[";
            bool firstC = true;
            while (cur)
            {
                if (!firstZ) zones += ",";
                if (!firstC) buckets += ",";
                firstZ = false; firstC = false;
                zones += zoneJson(cur->data);
                buckets += num(cur->data.zoneID);
                cur = cur->next;
            }
            buckets += "]}";
        }
        return "\"zones\":" + zones + "],\"hashTable\":{\"size\":" + num(Gridstorage::TABLE_SIZE) +
               ",\"buckets\":" + buckets + "]}";
    }
    string logsJson() const
    {
        string o = "\"logs\":{\"count\":" + num(storage->logCount) + ",\"capacity\":" + num(storage->logCapacity) + ",\"items\":[";
        for (int i = 0; i < storage->logCount; i++)
        {
            const Energylog& l = storage->logsArray[i];
            if (i) o += ",";
            o += "{\"index\":" + num(i) + ",\"zoneID\":" + num(l.zoneID) + ",\"timestamp\":" + str(l.timestamp) + ",\"kWh\":" + num(l.kWh) + "}";
        }
        return o + "]}";
    }
    static string bstNode(const Bstnode* n)
    {
        if (!n) return "null";
        return "{\"zone\":" + zoneJson(n->data) + ",\"left\":" + bstNode(n->left) + ",\"right\":" + bstNode(n->right) + "}";
    }
    string avlNode(Avlnode* n) const
    {
        if (!n) return "null";
        return "{\"zone\":" + zoneJson(n->data) + ",\"height\":" + num(n->height) +
               ",\"balance\":" + num(analytics->getBalance(n)) +
               ",\"left\":" + avlNode(n->left) + ",\"right\":" + avlNode(n->right) + "}";
    }
    string heapJson() const
    {
        string o = "\"heap\":{\"size\":" + num(optimizer->heapSize) + ",\"capacity\":" + num(optimizer->heapCapacity) + ",\"items\":[";
        for (int i = 0; i < optimizer->heapSize; i++)
        {
            if (i) o += ",";
            o += zoneJson(optimizer->heapArray[i]);
        }
        return o + "]}";
    }
    string graphJson() const
    {
        string o = "\"graph\":{\"vertices\":[";
        for (int i = 0; i < optimizer->vertexCount; i++)
        {
            if (i) o += ",";
            o += "{\"zone\":" + zoneJson(optimizer->vertices[i].zone) + ",\"edges\":[";
            Edgenode* e = optimizer->vertices[i].head;
            bool first = true;
            while (e)
            {
                if (!first) o += ",";
                first = false;
                o += "{\"dest\":" + num(e->destZoneID) + ",\"lineCapacity\":" + num(e->lineCapacity) + ",\"transmissionLoss\":" + num(e->transmissionLoss) + "}";
                e = e->next;
            }
            o += "]}";
        }
        return o + "]}";
    }
    string stateJson() const
    {
        return "\"state\":{" + hashTableJson() + "," + logsJson() + "," + heapJson() + "," + graphJson() +
               ",\"bst\":" + bstNode(analytics->bstRoot) + ",\"avl\":" + avlNode(analytics->avlRoot) +
               ",\"totalLogs\":" + num(storage->getTotalLogs()) +
               ",\"peak\":" + zoneJson(optimizer->peekMaxLoad()) + "}";
    }

    // ---- traversal traces (walk the real nodes with the same comparisons) ----
    string bstTrace(int id) const
    {
        string o = "[";
        Bstnode* n = analytics->bstRoot;
        bool first = true;
        while (n)
        {
            if (!first) o += ",";
            first = false;
            o += num(n->data.zoneID);
            if (id == n->data.zoneID) break;
            n = (id < n->data.zoneID) ? n->left : n->right;
        }
        return o + "]";
    }
    // mirrors rangeQueryAVL(): pre-checks, visit, then right subtree
    void avlTrace(Avlnode* n, double mn, double mx, vector<string>& out) const
    {
        if (!n) return;
        out.push_back("{\"id\":" + num(n->data.zoneID) + ",\"load\":" + num(n->data.currentLoad) +
                      ",\"match\":" + boolean(n->data.currentLoad >= mn && n->data.currentLoad <= mx) + "}");
        if (mn < n->data.currentLoad) avlTrace(n->left, mn, mx, out);
        if (mx > n->data.currentLoad) avlTrace(n->right, mn, mx, out);
    }

    // ---- the eight menu operations -----------------------------------------
    string handle(const vector<string>& a)
    {
        const string& cmd = a.empty() ? string() : a[0];
        auto argI = [&](size_t i) { return i < a.size() ? atoi(a[i].c_str()) : 0; };
        auto argD = [&](size_t i) { return i < a.size() ? atof(a[i].c_str()) : 0.0; };
        auto ok = [&](const string& op, const string& console, const string& extra) {
            return "{\"ok\":true,\"op\":" + str(op) + ",\"console\":" + str(console) +
                   (extra.empty() ? "" : "," + extra) + "," + stateJson() + "}";
        };

        if (cmd == "STATE") return ok("STATE", "", "");
        if (cmd == "RESET") { reset(); return ok("RESET", "Grid reloaded from loadInitialGrid().\n", ""); }

        if (cmd == "OP1")
        {
            string c = capture([&] { storage->displayAllZones(); });
            return ok("OP1", c, "");
        }
        if (cmd == "OP2")
        {
            // Same sequence as menu choice 2 in main.cpp.
            int id = argI(1);
            string time = a.size() > 2 ? a[2] : "";
            double kwh = argD(3);
            Gridzone* zone = storage->findZone(id);
            if (zone == nullptr)
                return ok("OP2", "Zone ID not found.\n", "\"found\":false,\"spike\":false");
            double avg = storage->getZoneAverageUsage(id);
            double previousLoad = zone->currentLoad;
            string c = capture([&] {
                storage->addEnergyLog(Energylog(id, time, kwh));
                analytics->archiveZoneBST(*zone);
                analytics->indexZoneAVL(*zone);
                optimizer->updateVertexLoad(id, kwh);
                cout << "Reading recorded successfully." << endl;
                if (avg > 0 && kwh > avg * 1.25)
                    cout << "AI Anomaly Alert: Usage spiked above average (" << avg << " kWh)!" << endl;
            });
            bool spike = avg > 0 && kwh > avg * 1.25;
            return ok("OP2", c, "\"found\":true,\"spike\":" + boolean(spike) + ",\"average\":" + num(avg) +
                                    ",\"previousLoad\":" + num(previousLoad) + ",\"zone\":" + zoneJson(*zone));
        }
        if (cmd == "OP3")
        {
            int id = argI(1);
            string c = capture([&] { storage->displayLogsByZone(id); });
            return ok("OP3", c, "\"zoneID\":" + num(id) + ",\"average\":" + num(storage->getZoneAverageUsage(id)));
        }
        if (cmd == "OP4")
        {
            int id = argI(1);
            Gridzone* found = analytics->findArchivedZone(id);
            string c = capture([&] {
                if (found != nullptr)
                    cout << "Found -> Name: " << found->zoneName << " | Load: " << found->currentLoad << " / " << found->maxCapacity << " kW" << endl;
                else
                    cout << "Zone not found in archive." << endl;
            });
            return ok("OP4", c, "\"found\":" + boolean(found != nullptr) + ",\"result\":" + (found ? zoneJson(*found) : string("null")) +
                                    ",\"path\":" + bstTrace(id));
        }
        if (cmd == "OP5")
        {
            double mn = argD(1), mx = argD(2);
            string ranking = capture([&] { analytics->displaySortedUsageAVL(); });
            string range = capture([&] { analytics->searchUsageRange(mn, mx); });
            vector<string> t;
            avlTrace(analytics->avlRoot, mn, mx, t);
            string trace = "[";
            for (size_t i = 0; i < t.size(); i++) trace += (i ? "," : "") + t[i];
            trace += "]";
            return ok("OP5", ranking + range, "\"rankingConsole\":" + str(ranking) + ",\"rangeConsole\":" + str(range) +
                                                  ",\"min\":" + num(mn) + ",\"max\":" + num(mx) + ",\"trace\":" + trace);
        }
        if (cmd == "OP6")
        {
            string c = capture([&] { optimizer->displayTopLoadZones(); });
            return ok("OP6", c, "");
        }
        if (cmd == "OP7")
        {
            string c = capture([&] { optimizer->displayGridTopology(); });
            return ok("OP7", c, "");
        }
        if (cmd == "OP8")
        {
            Gridzone peak = optimizer->peekMaxLoad();
            string c = capture([&] {
                cout << "Checking highest load zone automatically" << endl;
                optimizer->recommendLoadDistribution(peak.zoneID);
            });
            return ok("OP8", c, "\"target\":" + zoneJson(peak));
        }
        return "{\"ok\":false,\"error\":" + str("Unknown command: " + cmd) + "}";
    }
};

static vector<string> splitTabs(const string& line)
{
    vector<string> out;
    string cur;
    for (char c : line)
    {
        if (c == '\t') { out.push_back(cur); cur.clear(); }
        else if (c != '\r' && c != '\n') cur += c;
    }
    out.push_back(cur);
    return out;
}

int main()
{
    EnergyBridge bridge;
    string line;
    // announce readiness so the Python layer knows the engine started
    string hello = "{\"ok\":true,\"op\":\"READY\",\"engine\":\"EnergyMind C++ DSA engine\"}\n";
    fwrite(hello.data(), 1, hello.size(), stdout);
    fflush(stdout);
    while (getline(cin, line))
    {
        if (line.empty()) continue;
        if (line == "QUIT") break;
        string resp = bridge.handle(splitTabs(line)) + "\n";
        fwrite(resp.data(), 1, resp.size(), stdout);
        fflush(stdout);
    }
    return 0;
}
