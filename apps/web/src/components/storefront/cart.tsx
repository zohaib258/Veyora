'use client';

import Link from 'next/link';
import { useState } from 'react';
import { MARKET_NAMES, storeMoney } from '@/lib/services/storefront.service';
import { StoreAvailability } from './catalogue';
import { useStore } from './store-provider';

export function CartSummary() {
  const { market, quote, subtotal } = useStore();
  return (
    <div className="store-panel">
      <h2>Bag summary</h2>
      <p>
        {quote.reduce((sum, line) => sum + line.quantity, 0)} items · {MARKET_NAMES[market]}
      </p>
      <p>
        <strong>Subtotal {storeMoney(subtotal.toString(), market)}</strong>
      </p>
      <p>Demo orders include item prices only.</p>
    </div>
  );
}

export function CartPage() {
  const { market, quote, changeQuantity } = useStore();
  const [notice, setNotice] = useState('');
  return (
    <main className="store-container">
      <h1>Your bag</h1>
      <StoreAvailability>
        {!quote.length ? (
          <p>
            Your bag is empty. <Link href="/shop">Find something to wear</Link>
          </p>
        ) : (
          <div className="store-split">
            <div>
              <ul className="store-list">
                {quote.map((line) => (
                  <li key={line.variantId}>
                    <div>
                      {line.item ? (
                        <>
                          <Link href={'/shop/' + line.item.product.slug}>
                            {line.item.product.titleTranslations.en}
                          </Link>
                          <div>
                            {line.item.variant.sizeLabel} / {line.item.variant.colorName}
                          </div>
                        </>
                      ) : (
                        <strong>Unavailable item</strong>
                      )}
                      <p>
                        {line.item?.variant.price
                          ? storeMoney(
                              (
                                BigInt(line.quantity) *
                                BigInt(line.item.variant.price.amountMinorUnits)
                              ).toString(),
                              market,
                            )
                          : 'Pricing unavailable'}
                      </p>
                      {!line.valid && (
                        <p role="alert">Update the quantity or remove this item to proceed.</p>
                      )}
                    </div>
                    <div className="store-actions">
                      <span>Qty {line.quantity}</span>
                      <button
                        type="button"
                        disabled={line.quantity <= 1 || !line.item?.variant.price}
                        aria-label="Decrease quantity"
                        onClick={() => {
                          const available = line.item?.variant.stockOnHand ?? 0;
                          setNotice(
                            changeQuantity(
                              line.variantId,
                              Math.min(line.quantity - 1, Math.max(1, available)),
                            )
                              ? 'Quantity updated.'
                              : 'This size is unavailable.',
                          );
                        }}
                      >
                        −
                      </button>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={
                          !line.valid || line.quantity >= (line.item?.variant.stockOnHand ?? 0)
                        }
                        onClick={() => {
                          setNotice(
                            changeQuantity(line.variantId, line.quantity + 1)
                              ? 'Quantity updated.'
                              : 'Stock limit reached.',
                          );
                        }}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className="store-text-button"
                        onClick={() => {
                          changeQuantity(line.variantId, 0);
                          setNotice('Item removed.');
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <p role="status">{notice}</p>
            </div>
            <aside>
              <CartSummary />
              {quote.every((line) => line.valid) && (
                <Link className="store-button" href="/checkout">
                  Continue to checkout
                </Link>
              )}
            </aside>
          </div>
        )}
      </StoreAvailability>
    </main>
  );
}
