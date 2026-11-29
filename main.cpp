#include <iostream>
#include <string>
#include "Gridmodel.h" // links Gridzone and Energylog structs from Gridmodel.h
#include "Gridstorage.h" // links Gridstorage class (Dynamic Array + Hash Table) from Gridstorage.h
#include "Usageanalytics.h" // links Usageanalytics class (BST + AVL Tree) from Usageanalytics.h
#include "Loadoptimizer.h" // links Loadoptimizer class (Max-Heap + Graph) from Loadoptimizer.h
using namespace std;

void loadInitialGrid(Gridstorage& storage, Usageanalytics& analytics, Loadoptimizer& optimizer) // links all 3 module classes
{
    Gridzone z1(101, "Industrial Sector", 420.0, 500.0); // creates Gridzone from Gridmodel.h
    Gridzone z2(102, "Residential North", 180.0, 400.0); // creates Gridzone from Gridmodel.h
    Gridzone z3(103, "Commercial Hub", 310.0, 450.0); // creates Gridzone from Gridmodel.h
    Gridzone z4(104, "University Campus", 140.0, 350.0); // creates Gridzone from Gridmodel.h

    storage.addZone(z1); // stores in Hash Table in Gridstorage.cpp
    storage.addZone(z2); // stores in Hash Table in Gridstorage.cpp
    storage.addZone(z3); // stores in Hash Table in Gridstorage.cpp
    storage.addZone(z4); // stores in Hash Table in Gridstorage.cpp

    analytics.archiveZoneBST(z1); // inserts into BST in Usageanalytics.cpp
    analytics.archiveZoneBST(z2); // inserts into BST in Usageanalytics.cpp
    analytics.archiveZoneBST(z3); // inserts into BST in Usageanalytics.cpp
    analytics.archiveZoneBST(z4); // inserts into BST in Usageanalytics.cpp

    analytics.indexZoneAVL(z1); // inserts into AVL Tree in Usageanalytics.cpp
    analytics.indexZoneAVL(z2); // inserts into AVL Tree in Usageanalytics.cpp
    analytics.indexZoneAVL(z3); // inserts into AVL Tree in Usageanalytics.cpp
    analytics.indexZoneAVL(z4); // inserts into AVL Tree in Usageanalytics.cpp

    optimizer.addGridVertex(z1); // adds vertex to Graph in Loadoptimizer.cpp
    optimizer.addGridVertex(z2); // adds vertex to Graph in Loadoptimizer.cpp
    optimizer.addGridVertex(z3); // adds vertex to Graph in Loadoptimizer.cpp
    optimizer.addGridVertex(z4); // adds vertex to Graph in Loadoptimizer.cpp

    optimizer.pushHeap(z1); // inserts into Max-Heap in Loadoptimizer.cpp
    optimizer.pushHeap(z2); // inserts into Max-Heap in Loadoptimizer.cpp
    optimizer.pushHeap(z3); // inserts into Max-Heap in Loadoptimizer.cpp
    optimizer.pushHeap(z4); // inserts into Max-Heap in Loadoptimizer.cpp

    optimizer.addPowerLine(101, 102, 200.0, 2.5); // adds weighted edge in Loadoptimizer.cpp
    optimizer.addPowerLine(101, 103, 150.0, 4.1); // adds weighted edge in Loadoptimizer.cpp
    optimizer.addPowerLine(102, 104, 180.0, 1.8); // adds weighted edge in Loadoptimizer.cpp
    optimizer.addPowerLine(103, 104, 220.0, 3.0); // adds weighted edge in Loadoptimizer.cpp

    storage.addEnergyLog(Energylog(101, "08:00 AM", 390.0)); // appends Energylog to Dynamic Array in Gridstorage.cpp
    storage.addEnergyLog(Energylog(101, "09:00 AM", 420.0)); // appends Energylog to Dynamic Array in Gridstorage.cpp
    storage.addEnergyLog(Energylog(102, "09:00 AM", 180.0)); // appends Energylog to Dynamic Array in Gridstorage.cpp
    storage.addEnergyLog(Energylog(103, "09:00 AM", 310.0)); // appends Energylog to Dynamic Array in Gridstorage.cpp
    storage.addEnergyLog(Energylog(104, "09:00 AM", 140.0)); // appends Energylog to Dynamic Array in Gridstorage.cpp
}
int main()
{
    Gridstorage storage; // object of Gridstorage from Gridstorage.h
    Usageanalytics analytics; // object of Usageanalytics from Usageanalytics.h
    Loadoptimizer optimizer; // object of Loadoptimizer from Loadoptimizer.h
    loadInitialGrid(storage, analytics, optimizer);

    int choice = 0;
    while (choice != 9)
    {
        cout << "EnergyMind Smart Energy Management" << endl;
        cout << "1. Display All Grid Zones (Hash Table)" << endl;
        cout << "2. Add New Energy Reading & Detect Spike (Dynamic Array)" << endl;
        cout << "3. View Energy Logs for a Zone (Dynamic Array)" << endl;
        cout << "4. Search Archived Zone by ID (BST)" << endl;
        cout << "5. View Usage Ranking & Range Query (AVL Tree)" << endl;
        cout << "6. View Highest Load Zone (Max-Heap)" << endl;
        cout << "7. View Power Grid Connections (Weighted Graph)" << endl;
        cout << "8. Run AI Load Distribution Recommendation (Graph + Heap)" << endl;
        cout << "9. Exit" << endl;
        cout << "Enter choice: ";
        cin >> choice;

        if (choice == 1)
        {
            storage.displayAllZones(); // calls Hash Table display in Gridstorage.cpp
        }
        else if (choice == 2)
        {
            int id;
            string time;
            double kwh;
            cout << "Enter Zone ID: ";
            cin >> id;
            Gridzone* zone = storage.findZone(id); // looks up Gridzone pointer in Gridstorage.cpp
            if (zone == nullptr)
            {
                cout << "Zone ID not found." << endl;
                continue;
            }
            cout << "Enter Timestamp (e.g. 10:00AM): ";
            cin >> time;
            cout << "Enter Power Reading (kWh): ";
            cin >> kwh;
            double avg = storage.getZoneAverageUsage(id); // gets moving average from Dynamic Array in Gridstorage.cpp
            storage.addEnergyLog(Energylog(id, time, kwh)); // logs reading and updates load in Gridstorage.cpp
            analytics.archiveZoneBST(*zone); // updates BST record in Usageanalytics.cpp
            analytics.indexZoneAVL(*zone); // updates AVL index in Usageanalytics.cpp
            optimizer.updateVertexLoad(id, kwh); // updates Graph vertex and Max-Heap in Loadoptimizer.cpp
            cout << "Reading recorded successfully." << endl;
            if (avg > 0 && kwh > avg * 1.25)
            {
                cout << "AI Anomaly Alert: Usage spiked above average (" << avg << " kWh)!" << endl;
            }
        }
        else if (choice == 3)
        {
            int id;
            cout << "Enter Zone ID: ";
            cin >> id;
            storage.displayLogsByZone(id); // prints Dynamic Array logs from Gridstorage.cpp
        }
        else if (choice == 4)
        {
            int id;
            cout << "Enter Zone ID to search in BST: ";
            cin >> id;
            Gridzone* found = analytics.findArchivedZone(id); // searches BST in Usageanalytics.cpp
            if (found != nullptr)
            {
                cout << "Found -> Name: " << found->zoneName << " | Load: " << found->currentLoad << " / " << found->maxCapacity << " kW" << endl; // accesses Gridzone fields from Gridmodel.h
            }
            else
            {
                cout << "Zone not found in archive." << endl;
            }
        }
        else if (choice == 5)
        {
            double minLoad, maxLoad;
            analytics.displaySortedUsageAVL(); // prints in-order AVL traversal from Usageanalytics.cpp
            cout << "\nEnter Min Load (kW) for range search: ";
            cin >> minLoad;
            cout << "Enter Max Load (kW) for range search: ";
            cin >> maxLoad;
            analytics.searchUsageRange(minLoad, maxLoad); // runs AVL range query in Usageanalytics.cpp
        }
        else if (choice == 6)
        {
            optimizer.displayTopLoadZones(); // prints Max-Heap root from Loadoptimizer.cpp
        }
        else if (choice == 7)
        {
            optimizer.displayGridTopology(); // prints Weighted Graph adjacency list from Loadoptimizer.cpp
        }
        else if (choice == 8)
        {
            Gridzone peak = optimizer.peekMaxLoad(); // gets highest load Gridzone from Max-Heap in Loadoptimizer.cpp
            cout << "Checking highest load zone automatically" << endl;
            optimizer.recommendLoadDistribution(peak.zoneID); // runs AI load-shifting logic in Loadoptimizer.cpp
        }
        else if (choice == 9)
        {
            cout << "Exiting EnergyMind..." << endl;
        }
        else
        {
            cout << "Invalid choice. Try again." << endl;
        }
    }
    return 0;
}