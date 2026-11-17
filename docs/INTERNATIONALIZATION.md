# Veyora Internationalization, Localization & Global Expansion

**Document Version:** 1.2 (Internationalization Baseline)  
**Target Markets:** Pakistan (Stage 1), United Kingdom, United States, United Arab Emirates, Saudi Arabia, Germany (Post-Phase 1)  
**Supported Languages:** English (Baseline LTR), Urdu (RTL), Arabic (RTL Readiness)  
**Customs Standard:** DAP (Delivered at Place) Baseline with DDP (Delivered Duty Paid) Architectural Readiness  
**Corporate Entity:** Pakistani Business Entity Baseline

---

## 1. Market Configuration & Capabilities Matrix

The Veyora platform models each market as an independent operational entity in the database:

| Market Code | Market Name              |   Stage / Status    | Default Currency |  Default Locale   | Layout Direction | Customs Terms | Address Format Standard                                          |
| :---------: | :----------------------- | :-----------------: | :--------------: | :---------------: | :--------------: | :-----------: | :--------------------------------------------------------------- |
|  **`PK`**   | **Pakistan**             | **Stage 1 (Live)**  |    `PKR` (Rs)    | `ur-PK` / `en-PK` |    LTR & RTL     |   Domestic    | City, Area/Sector, Street, House No (Postal code optional).      |
|  **`GB`**   | **United Kingdom**       |   Stage 2 (Pilot)   |    `GBP` (£)     |      `en-GB`      |       LTR        |      DAP      | Street, City, County, Postcode (Strict alphanumeric validation). |
|  **`AE`**   | **United Arab Emirates** |   Stage 2 (Pilot)   |   `AED` (د.إ)    | `ar-AE` / `en-AE` |    LTR & RTL     |      DAP      | Emirate, City, Makani / Street / Building (No zip codes).        |
|  **`US`**   | **United States**        | Stage 3 (Expansion) |    `USD` ($)     |      `en-US`      |       LTR        |      DAP      | Street, City, State (2-letter code), ZIP (5-digit numeric).      |
|  **`DE`**   | **Germany**              | Stage 3 (Expansion) |    `EUR` (€)     |      `de-DE`      |       LTR        |      DAP      | Street + House No, 5-digit PLZ, City.                            |
|  **`SA`**   | **Saudi Arabia**         | Stage 4 (Expansion) |    `SAR` (﷼)     |      `ar-SA`      |  RTL Mandatory   |      DAP      | National Address: Building No, Street, District, Postal Code.    |

---

## 2. Bidirectional Layout Architecture (RTL / LTR)

The Next.js storefront (`apps/web`) is engineered for seamless bidirectional rendering:

```mermaid
graph TD
    Client["Client Request (Browser)"] --> Middleware["Next.js Internationalization Middleware"]
    Middleware --> LocaleDetection{"Detect Locale & Market Cookie"}

    LocaleDetection -->|Locale: 'ur-PK' or 'ar-SA'| RTLConfig["Configure Document: <html lang='ur' dir='rtl'>"]
    LocaleDetection -->|Locale: 'en-US' or 'en-GB'| LTRConfig["Configure Document: <html lang='en' dir='ltr'>"]

    RTLConfig --> TailwindRTL["Tailwind CSS Bidirectional Utilities (ms-, me-, ps-, pe-)"]
    LTRConfig --> TailwindLTR["Tailwind CSS Standard Utilities"]

    TailwindRTL & TailwindLTR --> UIComponents["Rendered UI Components (Navigation, Product Grid, Forms)"]
```

### RTL Styling Rules

1. **Logical Properties over Physical Properties:** Never use physical margin/padding (`ml-4`, `pr-2`, `left-0`). Always utilize logical CSS properties (`ms-4` for margin-inline-start, `pe-2` for padding-inline-end, `start-0`).
2. **Icon Mirroring:** Directional icons (back buttons, breadcrumb arrows, pagination chevrons) automatically invert when `dir="rtl"` is active. Brand logos, payment badges, and non-directional icons remain unaltered.
3. **Typography & Font Fallbacks:**
   - English / German: Inter / Roboto / System Sans-Serif.
   - Urdu: Noto Nastaliq Urdu / Noto Sans Arabic.
   - Arabic: Noto Sans Arabic.

---

## 3. Localized Content & Catalog Translation Architecture

Product information, category hierarchies, and size guidance store translations directly within PostgreSQL `JSONB` columns to avoid complex multi-table translation joins:

```json
{
  "title_translations": {
    "en": "Classic Men's Linen Kurta — Charcoal Black",
    "ur": "کلاسک مردانہ لینن کرتا — چارکول سیاہ",
    "ar": "كورتا كتان رجالي كلاسيكي — أسود فاحم"
  },
  "description_translations": {
    "en": "Crafted from 100% pure breathable Pakistani linen. Tailored with a modern band collar and minimalist horn buttons.",
    "ur": "100٪ خالص پاکستانی لینن سے تیار کردہ۔ جدید بینڈ کالر اور نفیس بٹنوں کے ساتھ۔",
    "ar": "مصنوع من الكتان الباكستاني الخالص بنسبة 100%. مصمم بياقة عصرية وأزرار أنيقة."
  }
}
```

### Fallback Fallback Strategy

If a product has not yet been translated into Urdu or Arabic, the API dynamically falls back to the English baseline string (`"en"`), guaranteeing that no missing translation errors or blank titles appear on the storefront.

---

## 4. International Customs, Duties & Incoterms (DAP vs. DDP)

### 4.1 Phase 1 Post-Launch Baseline: DAP (Delivered at Place)

- **Operational Scope:** Applied to all international orders originating from the Lahore Central Warehouse (`LHR-WH-01`) to the UK, US, UAE, Saudi Arabia, and Germany.
- **Legal Responsibility:**
  - Veyora acts as the exporter; the customer acts as the importer of record.
  - Destination customs clearance duties, import VAT/GST, and carrier disbursement fees are assessed upon arrival in the destination country and must be settled by the customer.
- **Mandatory Storefront Checkout Disclosures:**
  When an international delivery address is selected, the checkout interface renders a prominent advisory modal:
  > **Notice regarding international duties and taxes:**  
  > _Your order will be shipped from Pakistan under DAP (Delivered at Place) terms. Import duties, local VAT/sales tax, and customs clearance handling fees may be charged by your local customs authority or delivery carrier upon parcel arrival._

### 4.2 Future DDP (Delivered Duty Paid) Architectural Readiness

The pricing and checkout engine is architected with clear decoupling to support future DDP integration:

- `TaxConfiguration` table tracks country-specific VAT/duty rules (e.g. UK standard VAT 20%, German MwSt 19%, Saudi VAT 15%).
- The `Order` entity contains dedicated snapshot columns (`duty_total_minor_units`, `tax_total_minor_units`) allowing a seamless transition to automated landed-cost APIs (e.g. Zonos or carrier landed-cost calculators) when overseas sales volumes justify VAT registration.
