import { MarketCode } from '@veyora/types';

export function checkoutMode(market: MarketCode) {
  const pickupAddress = process.env.CHECKOUT_PICKUP_ADDRESS?.trim();
  const warehouseCode = process.env.CHECKOUT_PICKUP_WAREHOUSE_CODE?.trim();
  if (market === MarketCode.PK && pickupAddress && warehouseCode) {
    return { mode: 'pay-at-pickup', pickupAddress, warehouseCode } as const;
  }
  return { mode: process.env.NODE_ENV === 'production' ? 'unavailable' : 'development' } as const;
}
