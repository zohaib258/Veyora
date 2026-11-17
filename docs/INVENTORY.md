# Veyora Inventory Management & Concurrency Architecture

**Document Version:** 1.2 (Inventory Baseline)  
**Primary Hub:** Lahore Central Warehouse (`LHR-WH-01`)  
**Data Architecture:** Multi-Warehouse Ready  
**Concurrency Standard:** Zero Overselling Guarantee via Atomic SQL Conditional Updates & Row-Level Locks  
**Tracking Level:** Sellable Variant SKU (Color × Size × Fit)

---

## 1. Domain Overview & Inventory Model

In fashion retail, inventory tracking must operate strictly at the sellable variant level rather than the parent product level. A customer does not purchase a generic "Linen Shirt"; they purchase a specific "Linen Shirt — Olive Green — Large — Regular Fit".

```mermaid
graph TD
    Parent["Parent Product (e.g. Linen Shirt)"] --> Variant1["Variant A: Olive Green / Small (SKU: LIN-OLV-S)"]
    Parent --> Variant2["Variant B: Olive Green / Medium (SKU: LIN-OLV-M)"]
    Parent --> Variant3["Variant C: Olive Green / Large (SKU: LIN-OLV-L)"]

    Variant2 --> Bal1["Warehouse LHR-WH-01: On-Hand: 15, Reserved: 2, Available: 13"]
    Variant2 --> Bal2["Future Hub (e.g. KHI-WH-01): On-Hand: 0, Reserved: 0, Available: 0"]

    Bal1 --> Ledg["Immutable Stock Movement Ledger (Receipts, Allocations, Returns)"]
```

### Core Inventory Quantities

- **On-Hand Quantity (`on_hand_quantity`):** Total physical units present inside the warehouse facility.
- **Reserved Quantity (`reserved_quantity`):** Units allocated to active checkouts or confirmed orders pending packing.
- **Available to Promise (ATP):** Mathematically defined as:
  $$\text{Available Quantity} = \text{on\_hand\_quantity} - \text{reserved\_quantity}$$
- **Database Check Constraint:** Enforces that reserved stock never exceeds on-hand stock:
  ```sql
  CONSTRAINT chk_reserved_lte_on_hand CHECK (reserved_quantity <= on_hand_quantity)
  ```

---

## 2. Concurrency Safety & Flash-Sale Protection

During high-traffic marketing campaigns or seasonal flash sales, hundreds of concurrent shoppers may attempt to purchase the same limited-inventory SKU simultaneously. The system implements a **two-tier reservation architecture** to eliminate race conditions and deadlocks:

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Shopper A (Concurrent)
    participant Checkout as Checkout Engine
    participant DB as PostgreSQL (LHR-WH-01)

    Customer->>Checkout: Proceed to Checkout (Quantity: 1)
    Note over Checkout,DB: Execute Atomic SQL Reservation
    Checkout->>DB: UPDATE inventory_balances<br/>SET reserved_quantity = reserved_quantity + 1<br/>WHERE warehouse_id = 'LHR-WH-01' AND variant_id = 'VAR_101'<br/>AND (on_hand_quantity - reserved_quantity) >= 1;

    alt Rows Affected == 1 (Stock Available)
        DB-->>Checkout: Success (1 row updated)
        Checkout->>DB: INSERT INTO stock_reservations (status: 'PENDING', expires_at: NOW() + 15m)
        Checkout-->>Customer: Reservation Confirmed (15-Minute Price & Stock Freeze)
    else Rows Affected == 0 (Stock Depleted / Race Condition)
        DB-->>Checkout: Zero rows updated (Stock exhausted)
        Checkout-->>Customer: 409 Conflict ("Item became out of stock during checkout")
    end
```

### 2.1 Deadlock Prevention Strategy

When an order contains multiple line items (e.g., a shirt, trousers, and a belt), reserving stock concurrently across multiple transactions can induce database deadlocks if rows are locked in random order.

- **Deterministic Locking Order:** The system sorts all variant IDs in ascending alphanumeric order before issuing updates:
  ```typescript
  const sortedItems = [...items].sort((a, b) => a.variantId.localeCompare(b.variantId));
  ```
  Because all concurrent transactions acquire row locks in the exact same sequence, circular wait conditions (deadlocks) are mathematically impossible.

---

## 3. Stock Reservation Lifecycle & State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: Customer Enters Checkout (15-Min TTL)

    PENDING --> COMMITTED: Payment Captured / COD OTP Verified
    PENDING --> RELEASED: Customer Abandons Checkout / Cart Item Removed
    PENDING --> EXPIRED: 15-Minute Reservation Timer Elapses

    COMMITTED --> FULFILLED: Order Picked, Packed & Dispatched
    COMMITTED --> RESTOCKED: Order Cancelled / RMA Return Approved

    RELEASED --> [*]
    EXPIRED --> [*]
    FULFILLED --> [*]
    RESTOCKED --> [*]
```

### 3.1 Reservation Expiration Worker

A background job running every 60 seconds (via BullMQ / Redis) sweeps for expired reservations:

```sql
-- Sweep expired reservations
WITH expired AS (
    UPDATE stock_reservations
    SET status = 'EXPIRED', updated_at = CURRENT_TIMESTAMP
    WHERE status = 'PENDING' AND expires_at < CURRENT_TIMESTAMP
    RETURNING id, variant_id, warehouse_id, quantity
)
UPDATE inventory_balances ib
SET reserved_quantity = ib.reserved_quantity - e.quantity
FROM expired e
WHERE ib.warehouse_id = e.warehouse_id AND ib.variant_id = e.variant_id;
```

---

## 4. Immutable Stock Movement Ledger

Every physical movement of apparel inside the warehouse generates an immutable audit record in `stock_movements`. This enables complete historical reconstruction of inventory levels at any historical point in time.

| Movement Type            | Trigger Event                                                      | `quantity_delta` |       `on_hand_quantity` Effect        |
| :----------------------- | :----------------------------------------------------------------- | :--------------: | :------------------------------------: |
| **`PURCHASE_RECEIPT`**   | Inbound supplier delivery accepted at warehouse loading dock.      | Positive (`+N`)  |               Increments               |
| **`ORDER_FULFILLMENT`**  | Order parcel packed and handed over to courier / rider.            | Negative (`-N`)  | Decrements (and decrements `reserved`) |
| **`RETURN_RESTOCK`**     | Returned item passes inspection and returns to sellable inventory. | Positive (`+N`)  |               Increments               |
| **`DAMAGE_SCRAP`**       | Item damaged in transit or identified with fabric defect.          | Negative (`-N`)  | Decrements (written off to quarantine) |
| **`CYCLE_COUNT_ADJ`**    | Physical inventory audit discovers surplus or shrinkage.           |   Delta (`±N`)   |    Adjusts to match physical count     |
| **`WAREHOUSE_TRANSFER`** | Future transfer of stock between hubs (e.g. Lahore to Karachi).    |   Delta (`±N`)   |  Transferred between balance records   |

---

## 5. Warehouse Operations & Reverse Logistics

### 5.1 Order Picking & Packing Workflow

1. **Wave / Batch Picking:** When an order transitions to `CONFIRMED`, an allocation record assigns the order to `LHR-WH-01`. Pick lists group orders by warehouse aisle and bin location.
2. **Packing Station Verification:** Staff scan the SKU barcode on the garment tag using a handheld scanner; the system verifies that the scanned SKU matches the `order_items` snapshot.
3. **Dispatch Manifest:** Once packed, the parcel is weighed. The system logs the final weight, generates the shipping airway bill (AWB), updates the order to `PACKED`, and decrements both physical on-hand and reserved balances simultaneously.

### 5.2 Returns & Inspection Grading

When a returned garment arrives back at `LHR-WH-01`, it is routed to the quality inspection bay:

1. **Grade A (Restockable):** Garment is unworn, original tags attached, no odors/stains.
   - Action: System executes `RETURN_RESTOCK`, increments `on_hand_quantity`, and triggers customer exchange dispatch or refund release.
2. **Grade B (Damaged / Defective):** Garment exhibits factory defect or customer wear damage.
   - Action: System logs `DAMAGE_SCRAP` into quarantined inventory; item is not returned to active sellable stock.
3. **Wrong Item:** Returned garment does not match order SKU.
   - Action: Flagged for investigation; customer support ticket initiated.
