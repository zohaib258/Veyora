# Veyora Payment Subsystem & Provider Adapters

**Document Version:** 1.2 (Payments Baseline)  
**Scope:** Phase 1 Mandatory Domestic Pakistan Launch (PKR) + Post-Phase 1 International Readiness  
**Mandate:** All 6 approved Pakistani payment options are mandatory Phase 1 requirements; none may be removed without explicit owner approval.  
**Security Standard:** Zero Cardholder Data (PCI-DSS SAQ A), Server-to-Server Verification, Cryptographic Webhooks

---

## 1. Phase 1 Payment Matrix & Provider Architecture

```mermaid
graph TD
    Checkout["Storefront Checkout (Next.js)"] --> PaymentHub["Payment Adapter Hub (NestJS)"]

    subgraph Phase1Adapters ["Phase 1 Mandatory Payment Adapters"]
        PaymentHub --> Safepay["1. Safepay Adapter (Cards / Tokenized Checkout)"]
        PaymentHub --> JazzCash["2. JazzCash Adapter (MWallet / OTC / Direct Debit)"]
        PaymentHub --> Easypaisa["3. Easypaisa Adapter (Mobile Account / Cards / OTC)"]
        PaymentHub --> NayaPay["4. NayaPay Adapter (NayaPay Arc / Raast Dynamic QR)"]
        PaymentHub --> BankTransfer["5. Bank Transfer Adapter (Manual IBFT + Slip Upload)"]
        PaymentHub --> COD["6. Cash on Delivery Adapter (Mandatory SMS OTP Verified)"]
    end

    subgraph VerificationWorkflows ["Verification & Execution Engines"]
        Safepay --> S2S1["HMAC Signature + S2S Tracker Query"]
        JazzCash --> S2S2["pp_SecureHash HMAC + Status Inquiry API"]
        Easypaisa --> S2S3["IPN Signature Validation + Status Inquire"]
        NayaPay --> S2S4["Arc Cryptographic Webhook Listener"]
        BankTransfer --> ManualReview["Finance Manager Manual Sign-off Dashboard"]
        COD --> SMSGateway["SMS OTP Engine (6-Digit Code / 3-Min TTL)"]
    end

    subgraph PersistenceAndLedger ["Financial Ledger & Persistence"]
        S2S1 & S2S2 & S2S3 & S2S4 & ManualReview & SMSGateway --> DB[(PostgreSQL Ledger)]
        DB --> Outbox[("outbox_events Table")]
    end
```

---

## 2. Universal Payment Provider Interface (`IPaymentProvider`)

To ensure modularity and prevent vendor lock-in, all payment adapters adhere to a standardized contract:

```typescript
// packages/contracts/src/payments/payment-provider.interface.ts

export interface PaymentInitRequest {
  paymentAttemptId: string;
  orderNumber: string;
  amountMinorUnits: bigint;
  currencyCode: string;
  customer: {
    id: string;
    email: string;
    phone: string;
    fullName: string;
  };
  returnUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
}

export interface PaymentInitResult {
  actionRequired: 'REDIRECT' | 'OTP' | 'MANUAL_VERIFICATION' | 'NONE';
  redirectUrl?: string;
  clientToken?: string;
  providerTransactionId?: string;
  expiresAt: Date;
}

export interface WebhookVerificationResult {
  isValid: boolean;
  providerEventId: string;
  eventType: string;
  orderNumber: string;
  amountMinorUnits: bigint;
  currencyCode: string;
  isSuccessful: boolean;
  rawPayload: Record<string, unknown>;
  errorMessage?: string;
}

export interface RefundRequest {
  paymentAttemptId: string;
  providerTransactionId: string;
  amountMinorUnits: bigint;
  currencyCode: string;
  reason: string;
}

export interface RefundResult {
  isSuccessful: boolean;
  refundTransactionId: string;
  refundedAmountMinorUnits: bigint;
  rawPayload: Record<string, unknown>;
  errorMessage?: string;
}

export interface IPaymentProvider {
  readonly providerName: string;
  initializePayment(req: PaymentInitRequest): Promise<PaymentInitResult>;
  verifyWebhook(
    headers: Record<string, string>,
    rawBody: Buffer,
  ): Promise<WebhookVerificationResult>;
  pollTransactionStatus(providerTransactionId: string): Promise<WebhookVerificationResult>;
  processRefund(req: RefundRequest): Promise<RefundResult>;
}
```

---

## 3. Mandatory Phase 1 Provider Deep Dive

### 3.1 Safepay Adapter (Cards & Tokenized Checkout)

- **Role:** Primary credit and debit card acquiring (Visa, Mastercard, PayPak) + digital checkout.
- **API Documentation:** `https://apidocs.getsafepay.com/`
- **Onboarding & Eligibility:** Registered Pakistani business entity (Sole Proprietorship or SECP Private Limited), NTN certificate, corporate bank account details, and director CNIC.
- **Technical Integration Flow:**
  1. API invokes Safepay Checkout API (`POST /order/v1/init`) to create a `tracker` token.
  2. Customer is redirected to Safepay Hosted Checkout.
  3. Upon payment completion, Safepay issues an asynchronous server-to-server webhook containing `X-SFPY-SIGNATURE`.
  4. Webhook handler validates the HMAC-SHA256 signature using the shared secret, confirms transaction status via S2S tracker lookup, logs the event in `payment_events`, and transitions order to `PAID`.
- **Refund Support:** Supported via API (`POST /order/v1/refund`).
- **Settlement Cycle:** Typically T+2 business days into merchant's Pakistani bank account.

### 3.2 JazzCash Adapter (Mobile Wallet, OTC & Cards)

- **Role:** Mobile Wallet (MWallet) direct debit, OTC voucher payments, and debit cards.
- **API Documentation:** `https://jazzcash.alihamas.pk/docs/getting-started`
- **Onboarding & Eligibility:** Mobilink Microfinance Bank Merchant Corporate Account, NTN, CNIC of signatories, corporate bank account statement.
- **Technical Integration Flow:**
  1. For MWallet: Customer inputs JazzCash mobile number; system issues `POST /Application/MWallet` with `pp_SecureHash` (HMAC-SHA256).
  2. Customer receives instant MPIN push notification on their mobile phone to authorize the transaction.
  3. JazzCash issues an Instant Payment Notification (IPN) callback to Veyora's webhook endpoint.
  4. System verifies `pp_ResponseCode === '000'` and cross-checks status via the Status Inquiry API (`/Application/StatusInquiry`).
- **Refund Support:** Supported via JazzCash Merchant Portal and refund API (`/Application/RefundTransaction`).
- **Settlement Cycle:** T+1 directly into JazzCash merchant account with automated sweep.

### 3.3 Easypaisa Adapter (Mobile Account & OTC)

- **Role:** Easypaisa Mobile Account (MA) direct debit, OTC tokenization, and card acceptance.
- **API Documentation:** Easypaisa Open API Platform / Partner Onboarding.
- **Onboarding & Eligibility:** Telenor Microfinance Bank Corporate Account, Company NTN, Form 29/A, CNICs.
- **Technical Integration Flow:**
  1. For MA payments: API creates payment token (`/api/v1/initiate`) passing merchant credentials and order details.
  2. Customer approves USSD / in-app push notification with their account PIN.
  3. Easypaisa sends callback IPN. Veyora validates hash token, records event, and sets order payment status to `PAID`.
- **Refund Support:** Supported via Easypaisa Merchant Dashboard and automated refund API.
- **Settlement Cycle:** T+1 to T+2 into linked corporate bank account.

### 3.4 NayaPay Arc Adapter (Direct Merchant & Raast QR)

- **Role:** NayaPay digital wallet direct payments, Visa debit cards, and Raast dynamic QR codes.
- **API Documentation:** NayaPay Arc Business Platform.
- **Onboarding & Eligibility:** NayaPay Business Account (Sole Proprietor or SECP Company), verified NTN, and biometric verification of business directors.
- **Technical Integration Flow:**
  1. API invokes NayaPay Arc session endpoint (`POST /v1/payment_sessions`) to generate a dynamic checkout URL or Raast QR code.
  2. Customer approves transaction inside the NayaPay mobile app or scans the Raast QR from any Pakistani banking app.
  3. NayaPay Arc dispatches signed webhook (`payment.succeeded`).
  4. System verifies asymmetric cryptographic signature and updates order status.
- **Refund Support:** Supported via NayaPay Arc Merchant Portal.
- **Settlement Cycle:** T+1 direct settlement.

### 3.5 Manual Bank Transfer (Interbank Funds Transfer - IBFT)

- **Role:** Direct bank-to-bank transfer for high-value purchases or customers without digital wallets.
- **Workflow & Operational Safeguards:**
  1. Customer selects Bank Transfer at checkout.
  2. Order is confirmed in status `PAYMENT_PENDING` with an assigned 24-hour stock reservation window.
  3. Storefront displays Veyora's corporate bank credentials (Bank Name, Account Title, IBAN, Raast ID) and a dedicated order reference code.
  4. Customer transfers funds via their banking app and uploads a screenshot of the transaction receipt.
  5. The submission is queued in the **Finance Manager** administrative dashboard.
  6. The Finance Manager cross-checks the physical bank statement; upon clicking **Approve**, the order transitions to `PAID` and enters the warehouse fulfillment queue.
  7. If proof is not uploaded within 24 hours, the order is automatically cancelled and the reserved stock is released.

### 3.6 Cash on Delivery (COD) with Mandatory SMS OTP

- **Role:** Cash collected upon parcel handover by courier or own fleet rider.
- **Abuse & Return-to-Origin (RTO) Controls:**
  - Unverified COD carries heavy return rejection costs in Pakistani e-commerce.
  - **Mandatory SMS OTP Verification:**
    1. Customer enters mobile phone number at checkout.
    2. System generates a secure 6-digit numeric OTP and dispatches it via SMS with a 3-minute expiration.
    3. Order creation is blocked until the customer successfully validates the OTP code.
  - **Configurable Policy Limits:**
    - Maximum COD order threshold: Default 25,000 PKR (orders exceeding this must use digital rails).
    - Blacklist Rule: Phone numbers with 2 or more previous delivery refusals are automatically barred from selecting COD.
- **Reconciliation Workflow:**
  - Delivery agents (riders or couriers) remit collected cash against courier tracking numbers.
  - Finance module reconciles bank settlement remittances against delivered COD orders.

---

## 4. Payment Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> INITIATED: Customer selects method & initiates payment
    INITIATED --> PENDING_CUSTOMER: Awaiting Redirect / OTP / Bank Slip Upload

    PENDING_CUSTOMER --> CAPTURED: Verified Webhook OR Approved Bank Slip OR Delivered COD
    PENDING_CUSTOMER --> FAILED: Gateway Rejection / Timeout / Invalid OTP
    PENDING_CUSTOMER --> CANCELLED: Customer Abandons / Expired Bank Slip

    CAPTURED --> PARTIALLY_REFUNDED: Partial Return Approved
    CAPTURED --> FULLY_REFUNDED: Complete Order RMA Refunded

    FAILED --> [*]
    CANCELLED --> [*]
    FULLY_REFUNDED --> [*]
```

---

## 5. Security & Inviolable Financial Guardrails

1. **Never Trust Frontend Responses:** An order's payment status is **never** updated to `PAID` based on browser redirects, client-side callbacks, or query parameters. Status changes require a verified server-to-server webhook or direct API status inquiry.
2. **Never Simulate Production Payments:** Mock payment bypasses exist strictly within automated test environments. The production build prohibits simulated success flows.
3. **Webhook Deduplication & Replay Protection:** Every inbound webhook is logged in `payment_events` with a unique constraint on `(provider_name, provider_event_id)`. Replayed webhooks are acknowledged with HTTP 200 without re-executing business logic.
4. **Minor Unit Integer Precision:** All payment records store amounts as `BIGINT` minor units. Fractional cents or paisas are handled according to standard currency exponent rules.
