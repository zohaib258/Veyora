# Veyora Logistics, Couriers & Reverse Logistics (RMA)

**Document Version:** 1.2 (Shipping & Returns Baseline)  
**Domestic Model:** Hybrid (Lahore Own Delivery Fleet + Commercial Courier Partners)  
**Fulfillment Hub:** Central Warehouse, Lahore, Pakistan (`LHR-WH-01`)  
**Priority Couriers:** TCS, Leopards Express, Trax Logistics  
**Reverse Logistics:** RMA Workflow with Warehouse Physical Inspection & Size/Color Exchanges

---

## 1. Domestic Hybrid Delivery Architecture

Veyora optimizes urban speed and economics in Lahore while securing nationwide delivery reach through commercial couriers:

```mermaid
graph TD
    PackedOrder["Order Status: PACKED (at LHR-WH-01)"] --> GeoRouter{"Delivery Address Router"}

    GeoRouter -->|City: Lahore AND Zone: Active| OwnFleetQueue["Lahore Own Delivery Fleet Queue"]
    GeoRouter -->|City: Outside Lahore OR Unserviced Zone| CourierRouter["Commercial Courier Adapter Hub"]

    subgraph OwnFleetOperations ["Lahore Own Fleet Operations"]
        OwnFleetQueue --> AdminAssign["Dispatcher Rider Assignment"]
        AdminAssign --> RiderApp["Rider Mobile Web View"]
        RiderApp --> OutForDeliv1["Status: OUT_FOR_DELIVERY"]
        OutForDeliv1 --> CapturePOD["Doorstep Digital POD (Signature / Photo)"]
        CapturePOD --> CollectCash["Collect COD Cash (if applicable)"]
        CollectCash --> RemitShift["End-of-Shift Cash Remittance at LHR-WH-01"]
    end

    subgraph CommercialCouriers ["Commercial Courier Operations"]
        CourierRouter --> CourierChoice{"Courier Allocation Policy"}
        CourierChoice -->|Rule: Premium / High Value| TCS["TCS Express Adapter"]
        CourierChoice -->|Rule: Regional Punjab / Sindh| Leopards["Leopards Courier Adapter"]
        CourierChoice -->|Rule: Fast E-Commerce / Urban| Trax["Trax Logistics Adapter"]
        TCS & Leopards & Trax --> GenerateAWB["Generate Shipping Label & Tracking Number"]
        GenerateAWB --> Handover["Courier Hub Handover (Daily Manifest)"]
        Handover --> CourierWebhooks["Inbound Webhooks / Status Polling"]
    end
```

---

## 2. Universal Courier Provider Interface (`ICourierProvider`)

```typescript
// packages/contracts/src/logistics/courier-provider.interface.ts

export interface CreateShipmentPayload {
  orderNumber: string;
  recipient: {
    fullName: string;
    phone: string;
    secondaryPhone?: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    postalCode?: string;
  };
  pickupWarehouseCode: string; // 'LHR-WH-01'
  packageDetails: {
    weightGrams: number;
    lengthCm?: number;
    widthCm?: number;
    heightCm?: number;
    itemSummary: string;
    pieceCount: number;
  };
  isCod: boolean;
  codAmountMinorUnits?: bigint;
}

export interface ShipmentBookingResult {
  courierCode: 'TCS' | 'LEOPARDS' | 'TRAX';
  trackingNumber: string;
  bookingReference: string;
  shippingLabelUrl?: string;
  estimatedDeliveryDate?: Date;
}

export interface TrackingMilestone {
  trackingNumber: string;
  status: 'PICKED_UP' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'FAILED' | 'RTO';
  location?: string;
  timestamp: Date;
  remarks?: string;
}

export interface ICourierProvider {
  readonly courierCode: string;
  bookShipment(payload: CreateShipmentPayload): Promise<ShipmentBookingResult>;
  cancelShipment(trackingNumber: string): Promise<boolean>;
  getTrackingStatus(trackingNumber: string): Promise<TrackingMilestone>;
  generateAirwayBill(trackingNumber: string): Promise<Buffer | string>;
  parseTrackingWebhook(
    headers: Record<string, string>,
    payload: unknown,
  ): Promise<TrackingMilestone>;
}
```

---

## 3. Priority Commercial Courier Partner Details

### 3.1 TCS Express Adapter

- **Footprint:** Largest nationwide logistics network in Pakistan with extensive presence in second and third-tier cities.
- **API Integration:** RESTful booking and tracking APIs.
- **COD Settlement:** Weekly direct bank transfer with downloadable statement reconciliation.
- **RTO Process:** Automatic return dispatch to `LHR-WH-01` upon 3 consecutive failed delivery attempts.

### 3.2 Leopards Courier Adapter

- **Footprint:** Highly cost-effective express network across Punjab and Sindh.
- **API Integration:** JSON REST API supporting automated AWB generation.
- **COD Settlement:** Bi-weekly bank settlement against manifest reconciliation sheets.

### 3.3 Trax Logistics Adapter

- **Footprint:** Fast-growing e-commerce specialist with modern API infrastructure and real-time push webhooks.
- **API Integration:** Modern REST API with automatic tracking webhooks pushed on every delivery scan milestone.
- **COD Settlement:** Twice-weekly automated bank transfer with granular transaction reports.

---

## 4. Lahore Own Delivery Fleet Operations

### 4.1 Zone Management

- Zones are dynamically defined in the `delivery_zones` table (e.g., DHA & Cantt, Gulberg & Model Town, Johar Town & Faisal Town).
- The Dispatcher can toggle zones on or off based on rider capacity without code changes.

### 4.2 Rider Mobile Web Interface

- Riders log in using their credentials and see a daily manifest of assigned orders.
- Interface provides turn-by-turn navigation links, customer call triggers, and delivery completion forms.

### 4.3 Proof of Delivery (POD) & Cash Remittance

- **Digital POD:** Rider captures the recipient's signature on their mobile touchscreen and uploads a photo of the delivered parcel at the doorstep.
- **Cash Reconciliation:**
  1. Rider marks the exact cash collected (minor units).
  2. Order transitions to `DELIVERED`.
  3. At the end of the shift, the rider presents physical cash to the **Lahore Warehouse Cashier**.
  4. The Cashier verifies the amount and clicks **Confirm Cash Remitted**, closing the rider's daily ledger.

---

## 5. Reverse Logistics (RMA), Exchanges & Restocking

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Shopper
    participant Portal as Customer Portal / Web
    participant Support as Support / Order Manager
    participant Courier as Reverse Courier / Rider
    participant WH as Inspection Bay (LHR-WH-01)
    participant Finance as Finance Manager

    Customer->>Portal: Submit Return / Exchange Request (Reason: Size Too Small)
    Portal->>Support: Create RMA Record (status: 'REQUESTED')
    Support->>Support: Approve Return (status: 'APPROVED')
    Support->>Courier: Book Reverse Pickup from Customer Address
    Courier->>Customer: Collect Return Parcel & Tag with RMA Number
    Courier->>WH: Deliver Return Parcel to LHR-WH-01
    WH->>WH: Inspect Garment Condition (Grade: RESTOCKABLE)

    alt Customer Requested Size Exchange
        WH->>Portal: Trigger Child Replacement Order (Target Variant: Medium)
        Note over WH,Portal: Replacement order enters warehouse packing queue
    else Customer Requested Refund
        WH->>Finance: Notify Return Inspected & Restocked
        Finance->>Finance: Release Refund via Payment Adapter
    end
```

### Inspection Grading Matrix

| Inspection Grade    | Garment Physical Criteria                                                   | System Disposition & Action                                                                | Financial Impact                                                  |
| :------------------ | :-------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- | :---------------------------------------------------------------- |
| **`RESTOCKABLE`**   | Unworn, unaltered, original price tags attached, original packaging intact. | Increment `on_hand_quantity` in `LHR-WH-01`. Log `StockMovement` of type `RETURN_RESTOCK`. | Full refund or zero-cost exchange order generated.                |
| **`DAMAGED_SCRAP`** | Stained, washed, torn, perfume odors, or damaged zipper.                    | Move to quarantined non-sellable scrap ledger. Do NOT increment sellable stock.            | Return rejected, or partial store credit issued per store policy. |
| **`WRONG_ITEM`**    | Item received does not match order SKU or return authorization.             | Hold parcel in dispute bay; trigger high-priority support ticket.                          | Refund blocked pending customer dispute resolution.               |
