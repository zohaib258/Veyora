import { MarketCode, CurrencyCode } from '@veyora/types';

export default function HomePage() {
  return (
    <main style={{ padding: '3rem 2rem', maxWidth: '1200px', margin: '0 auto' }}>
      <header style={{ borderBottom: '1px solid #eaeaea', paddingBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '2.5rem', fontWeight: 700, margin: 0, letterSpacing: '-0.02em' }}>
          VEYORA
        </h1>
        <p style={{ color: '#666', fontSize: '1.1rem', marginTop: '0.5rem' }}>
          Global Fashion E-Commerce Platform — Phase 1 Domestic Launch
        </p>
      </header>

      <section style={{ marginTop: '2.5rem' }}>
        <h2>Welcome to Veyora</h2>
        <p>
          Curated apparel collections for <strong>Men, Women, and Children</strong>.
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '1.5rem',
            marginTop: '2rem',
          }}
        >
          <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1.5rem' }}>
            <h3 style={{ marginTop: 0 }}>Create your account</h3>
            <p style={{ color: '#4a5568' }}>
              Track orders, save addresses and manage your devices with a secure Veyora account
              (optional two-factor authentication included).
            </p>
            <p style={{ display: 'flex', gap: '1rem' }}>
              <a href="/register">Register →</a>
              <a href="/login">Sign in →</a>
            </p>
          </div>

          <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1.5rem' }}>
            <h3 style={{ marginTop: 0 }}>Domestic Launch (Phase 1)</h3>
            <p>
              Primary Market: <strong>{MarketCode.PK}</strong> (Pakistan)
            </p>
            <p>
              Default Currency: <strong>{CurrencyCode.PKR}</strong>
            </p>
            <p>Fulfillment Hub: Central Warehouse, Lahore</p>
          </div>

          <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1.5rem' }}>
            <h3 style={{ marginTop: 0 }}>Approved Payment Rails</h3>
            <ul style={{ paddingLeft: '1.2rem', margin: 0, color: '#4a5568' }}>
              <li>Safepay (Debit / Credit Cards)</li>
              <li>JazzCash (Mobile Wallet & OTC)</li>
              <li>Easypaisa (Mobile Account & Cards)</li>
              <li>NayaPay Arc (Wallet & Raast QR)</li>
              <li>Manual Bank Transfer (IBFT)</li>
              <li>Cash on Delivery (SMS OTP Verified)</li>
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
