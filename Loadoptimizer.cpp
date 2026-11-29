#include "Loadoptimizer.h" // links declarations from Loadoptimizer.h and Gridzone from Gridmodel.h
Loadoptimizer::Loadoptimizer()
{
    heapCapacity = 10;
    heapSize = 0;
    heapArray = new Gridzone[heapCapacity]; // allocates Gridzone from Gridmodel.h
    vertexCount = 0;
}
Loadoptimizer::~Loadoptimizer()
{
    delete[] heapArray;

    for (int i = 0; i < vertexCount; i++)
    {
        Edgenode* current = vertices[i].head;
        while (current != nullptr)
        {
            Edgenode* temp = current;
            current = current->next;
            delete temp;
        }
    }
}
void Loadoptimizer::resizeHeap()
{
    int newCapacity = heapCapacity * 2;
    Gridzone* newArray = new Gridzone[newCapacity]; // allocates Gridzone from Gridmodel.h

    for (int i = 0; i < heapSize; i++)
    {
        newArray[i] = heapArray[i];
    }

    delete[] heapArray;
    heapArray = newArray;
    heapCapacity = newCapacity;
}
void Loadoptimizer::heapifyUp(int index)
{
    while (index > 0)
    {
        int parent = (index - 1) / 2;
        if (heapArray[index].currentLoad > heapArray[parent].currentLoad) // compares currentLoad from Gridmodel.h
        {
            Gridzone temp = heapArray[index]; // uses Gridzone from Gridmodel.h
            heapArray[index] = heapArray[parent];
            heapArray[parent] = temp;
            index = parent;
        }
        else
        {
            break;
        }
    }
}
void Loadoptimizer::heapifyDown(int index)
{
    while (true)
    {
        int largest = index;
        int left = 2 * index + 1;
        int right = 2 * index + 2;

        if (left < heapSize && heapArray[left].currentLoad > heapArray[largest].currentLoad) // compares currentLoad from Gridmodel.h
        {
            largest = left;
        }
        if (right < heapSize && heapArray[right].currentLoad > heapArray[largest].currentLoad) // compares currentLoad from Gridmodel.h
        {
            largest = right;
        }
        if (largest != index)
        {
            Gridzone temp = heapArray[index]; // uses Gridzone from Gridmodel.h
            heapArray[index] = heapArray[largest];
            heapArray[largest] = temp;
            index = largest;
        }
        else
        {
            break;
        }
    }
}
void Loadoptimizer::pushHeap(const Gridzone& zone) // receives Gridzone from Gridmodel.h
{
    for (int i = 0; i < heapSize; i++)
    {
        if (heapArray[i].zoneID == zone.zoneID) // checks zoneID from Gridmodel.h
        {
            heapArray[i] = zone;
            heapifyUp(i);
            heapifyDown(i);
            return;
        }
    }

    if (heapSize == heapCapacity)
    {
        resizeHeap();
    }
    heapArray[heapSize] = zone;
    heapifyUp(heapSize);
    heapSize++;
}
Gridzone Loadoptimizer::peekMaxLoad() const // returns Gridzone from Gridmodel.h
{
    if (heapSize == 0)
    {
        return Gridzone(); // returns default Gridzone from Gridmodel.h
    }
    return heapArray[0];
}
Gridzone Loadoptimizer::popMaxLoad() // returns Gridzone from Gridmodel.h
{
    if (heapSize == 0)
    {
        return Gridzone(); // returns default Gridzone from Gridmodel.h
    }
    Gridzone root = heapArray[0]; // uses Gridzone from Gridmodel.h
    heapArray[0] = heapArray[heapSize - 1];
    heapSize--;
    heapifyDown(0);
    return root;
}
bool Loadoptimizer::isHeapEmpty() const
{
    return heapSize == 0;
}
void Loadoptimizer::displayTopLoadZones() const
{
    cout << "\nPeak Load Monitor (Max-Heap Root)" << endl;
    if (heapSize == 0)
    {
        cout << "No zones monitored yet." << endl;
        return;
    }
    cout << "Highest Load Zone: " << heapArray[0].zoneName << " (ID: " << heapArray[0].zoneID << ")" << endl; // prints Gridzone fields from Gridmodel.h
    cout << "Current Load: " << heapArray[0].currentLoad << " / " << heapArray[0].maxCapacity << " kW" << endl; // prints Gridzone fields from Gridmodel.h
}
int Loadoptimizer::findVertexIndex(int zoneID) const
{
    for (int i = 0; i < vertexCount; i++)
    {
        if (vertices[i].zone.zoneID == zoneID) // checks zoneID from Gridmodel.h
        {
            return i;
        }
    }
    return -1;
}
void Loadoptimizer::addGridVertex(const Gridzone& zone) // receives Gridzone from Gridmodel.h
{
    int idx = findVertexIndex(zone.zoneID); // accesses zoneID from Gridmodel.h
    if (idx != -1)
    {
        vertices[idx].zone = zone;
        return;
    }
    if (vertexCount < MAX_VERTICES)
    {
        vertices[vertexCount].zone = zone;
        vertices[vertexCount].head = nullptr;
        vertexCount++;
    }
}
void Loadoptimizer::addPowerLine(int srcID, int destID, double lineCap, double loss)
{
    int srcIdx = findVertexIndex(srcID);
    int destIdx = findVertexIndex(destID);
    if (srcIdx == -1 || destIdx == -1)
    {
        return;
    }

    Edgenode* edge1 = new Edgenode(destID, lineCap, loss);
    edge1->next = vertices[srcIdx].head;
    vertices[srcIdx].head = edge1;

    Edgenode* edge2 = new Edgenode(srcID, lineCap, loss);
    edge2->next = vertices[destIdx].head;
    vertices[destIdx].head = edge2;
}
void Loadoptimizer::updateVertexLoad(int zoneID, double newLoad)
{
    int idx = findVertexIndex(zoneID);
    if (idx != -1)
    {
        vertices[idx].zone.currentLoad = newLoad; // updates currentLoad from Gridmodel.h
        pushHeap(vertices[idx].zone);
    }
}
void Loadoptimizer::displayGridTopology() const
{
    cout << "\nPower Grid Network (Weighted Graph)" << endl;
    for (int i = 0; i < vertexCount; i++)
    {
        cout << "Zone " << vertices[i].zone.zoneID << " (" << vertices[i].zone.zoneName << ") [" << vertices[i].zone.currentLoad << "/" << vertices[i].zone.maxCapacity << " kW] -> "; // prints Gridzone fields from Gridmodel.h
        Edgenode* edge = vertices[i].head;
        while (edge != nullptr)
        {
            cout << "Zone " << edge->destZoneID << " (Cap: " << edge->lineCapacity << " kW, Loss: " << edge->transmissionLoss << "%) | ";
            edge = edge->next;
        }
        cout << endl;
    }
}
void Loadoptimizer::recommendLoadDistribution(int overloadedZoneID)
{
    int srcIdx = findVertexIndex(overloadedZoneID);
    if (srcIdx == -1)
    {
        cout << "Zone not found in grid network." << endl;
        return;
    }

    Gridzone srcZone = vertices[srcIdx].zone; // copies Gridzone from Gridmodel.h
    double usagePercent = (srcZone.currentLoad / srcZone.maxCapacity) * 100.0; // uses currentLoad and maxCapacity from Gridmodel.h

    cout << "\nSmart Load Distribution Analysis" << endl;
    cout << "Target Zone: " << srcZone.zoneName << " (Usage: " << usagePercent << "%)" << endl; // prints zoneName from Gridmodel.h

    if (usagePercent < 80.0)
    {
        cout << "Status: Normal. No load shifting required." << endl;
        return;
    }

    double excessLoad = srcZone.currentLoad - (srcZone.maxCapacity * 0.75); // uses currentLoad and maxCapacity from Gridmodel.h
    Edgenode* edge = vertices[srcIdx].head;
    int bestNeighborIdx = -1;
    double lowestLoss = 999999.0;
    double transferableAmount = 0.0;

    while (edge != nullptr)
    {
        int neighborIdx = findVertexIndex(edge->destZoneID);
        if (neighborIdx != -1)
        {
            Gridzone neighbor = vertices[neighborIdx].zone; // uses Gridzone from Gridmodel.h
            double spareCapacity = (neighbor.maxCapacity * 0.80) - neighbor.currentLoad; // uses maxCapacity and currentLoad from Gridmodel.h

            if (spareCapacity > 0 && edge->transmissionLoss < lowestLoss)
            {
                lowestLoss = edge->transmissionLoss;
                bestNeighborIdx = neighborIdx;
                if (excessLoad < spareCapacity)
                {
                    transferableAmount = excessLoad;
                }
                else
                {
                    transferableAmount = spareCapacity;
                }
                if (transferableAmount > edge->lineCapacity)
                {
                    transferableAmount = edge->lineCapacity;
                }
            }
        }
        edge = edge->next;
    }

    if (bestNeighborIdx == -1 || transferableAmount <= 0)
    {
        cout << "Alert: Zone overloaded, but no connected neighbor has spare capacity." << endl;
        return;
    }

    cout << "Alert: Overload detected (" << excessLoad << " kW above safe threshold)." << endl;
    cout << "AI Recommendation: Shift " << transferableAmount << " kW to " << vertices[bestNeighborIdx].zone.zoneName << " (ID: " << vertices[bestNeighborIdx].zone.zoneID << ") with " << lowestLoss << "% line loss." << endl; // prints Gridzone fields from Gridmodel.h
}