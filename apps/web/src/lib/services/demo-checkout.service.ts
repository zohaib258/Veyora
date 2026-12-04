import { MarketCode, OrderStatus, PaymentProviderName, PaymentStatus } from '@veyora/types';
import { requireMockMode } from '@/lib/mock-mode';
import { getStorefront, type CartLine } from './storefront.service';

export interface DeliveryAddress {
  name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
}

export const EMPTY_ADDRESS: DeliveryAddress = {
  name: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  region: '',
  postalCode: '',
};

export const PAYMENT_LABELS: Record<PaymentProviderName, string> = {
  SAFEPAY: 'Safepay card',
  JAZZCASH: 'JazzCash',
  EASYPAISA: 'Easypaisa',
  NAYAPAY: 'NayaPay Arc',
  BANK_TRANSFER: 'Manual bank transfer',
  COD: 'Cash on delivery',
};

export function demoPaymentMethods(market: MarketCode) {
  return market === MarketCode.PK
    ? Object.values(PaymentProviderName)
    : [PaymentProviderName.SAFEPAY];
}

export const DEMO_CONFIRMATION_CODE = '246810';

export function requiresPostalCode(market: MarketCode): boolean {
  return market !== MarketCode.PK && market !== MarketCode.AE;
}

export function addressError(address: DeliveryAddress, market: MarketCode): string | null {
  if (
    !address.name.trim() ||
    !address.line1.trim() ||
    !address.city.trim() ||
    !address.region.trim()
  ) {
    return 'Enter the recipient, street address, city and region.';
  }
  if (
    !/^\+?[\d\s().-]{7,24}$/.test(address.phone.trim()) ||
    address.phone.replace(/\D/g, '').length < 7
  ) {
    return 'Enter a valid example phone number.';
  }
  if (market === MarketCode.US && !/^[a-z]{2}$/i.test(address.region.trim())) {
    return 'Enter the two-letter US state code.';
  }
  const postal = address.postalCode.trim();
  if (market === MarketCode.AE || (!requiresPostalCode(market) && !postal)) return null;
  if (
    market === MarketCode.GB
      ? !/^[a-z]{1,2}\d[a-z\d]?\s*\d[a-z]{2}$/i.test(postal)
      : !/^\d{5}$/.test(postal)
  ) {
    return 'Enter a valid postal code for the selected market.';
  }
  return null;
}

export function normalizeAddress(address: DeliveryAddress): DeliveryAddress {
  return {
    name: address.name.trim(),
    phone: address.phone.trim(),
    line1: address.line1.trim(),
    line2: address.line2.trim(),
    city: address.city.trim(),
    region: address.region.trim(),
    postalCode: address.postalCode.trim(),
  };
}

export interface DemoOrderLine {
  variantId: string;
  name: string;
  option: string;
  quantity: number;
  unitMinor: string;
}

export interface DemoOrder {
  id: string;
  market: MarketCode;
  createdAt: string;
  method: PaymentProviderName;
  status: OrderStatus.PAYMENT_PENDING;
  payment: PaymentStatus.UNPAID;
  city: string;
  totalMinor: string;
  lines: DemoOrderLine[];
}

const orderKey = 'veyora:store-preview:orders:';

export function readDemoSession(key: string): unknown {
  requireMockMode();
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function saveDemoSession(key: string, value: unknown): void {
  requireMockMode();
  window.sessionStorage.setItem(key, JSON.stringify(value));
}

function isDemoOrderLine(value: unknown): value is DemoOrderLine {
  if (!value || typeof value !== 'object') return false;
  const quantity: unknown = Reflect.get(value, 'quantity');
  const amount: unknown = Reflect.get(value, 'unitMinor');
  return (
    typeof Reflect.get(value, 'variantId') === 'string' &&
    typeof Reflect.get(value, 'name') === 'string' &&
    typeof Reflect.get(value, 'option') === 'string' &&
    typeof quantity === 'number' &&
    Number.isSafeInteger(quantity) &&
    quantity > 0 &&
    typeof amount === 'string' &&
    /^\d+$/.test(amount)
  );
}

function isDemoOrder(value: unknown): value is DemoOrder {
  if (!value || typeof value !== 'object') return false;
  const id: unknown = Reflect.get(value, 'id');
  const market: unknown = Reflect.get(value, 'market');
  const method: unknown = Reflect.get(value, 'method');
  const lines: unknown = Reflect.get(value, 'lines');
  const total: unknown = Reflect.get(value, 'totalMinor');
  const created: unknown = Reflect.get(value, 'createdAt');
  return (
    typeof id === 'string' &&
    /^DEMO-[a-z0-9-]+$/i.test(id) &&
    Object.values(MarketCode).some((code) => code === market) &&
    Object.values(PaymentProviderName).some((code) => code === method) &&
    Reflect.get(value, 'status') === OrderStatus.PAYMENT_PENDING &&
    Reflect.get(value, 'payment') === PaymentStatus.UNPAID &&
    typeof Reflect.get(value, 'city') === 'string' &&
    typeof created === 'string' &&
    Number.isFinite(Date.parse(created)) &&
    typeof total === 'string' &&
    /^\d+$/.test(total) &&
    Array.isArray(lines) &&
    lines.every(isDemoOrderLine)
  );
}

export function getDemoOrders(owner: string): DemoOrder[] {
  const saved = readDemoSession(orderKey + owner);
  return Array.isArray(saved) ? saved.filter(isDemoOrder) : [];
}

interface DemoOrderInput {
  id: string;
  owner: string;
  market: MarketCode;
  address: DeliveryAddress;
  email: string;
  method: PaymentProviderName;
  verificationCode: string;
  lines: (CartLine & { expectedMinor: string })[];
}

export async function createDemoOrder(input: DemoOrderInput): Promise<DemoOrder> {
  requireMockMode();
  const existing = getDemoOrders(input.owner).find((order) => order.id === input.id);
  if (existing) return existing;
  const error = addressError(input.address, input.market);
  if (error) throw new Error(error);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))
    throw new Error('Enter a valid example email address.');
  if (
    (input.owner === 'guest' || input.method === PaymentProviderName.COD) &&
    input.verificationCode !== DEMO_CONFIRMATION_CODE
  ) {
    throw new Error('Enter the displayed checkout preview code.');
  }
  if (!demoPaymentMethods(input.market).includes(input.method))
    throw new Error('Choose a payment method for this market.');
  if (
    input.lines.length === 0 ||
    new Set(input.lines.map((line) => line.variantId)).size !== input.lines.length
  ) {
    throw new Error('Review the items in your bag.');
  }

  const { products } = await getStorefront(input.market);
  const variants = new Map(
    products.flatMap((product) =>
      product.variants.map((variant) => [variant.id, { product, variant }]),
    ),
  );
  const lines = input.lines.map(({ variantId, quantity, expectedMinor }) => {
    const item = variants.get(variantId);
    if (
      !item?.variant.price ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > item.variant.stockOnHand
    ) {
      throw new Error('One or more sizes are unavailable. Review your bag.');
    }
    if (item.variant.price.amountMinorUnits !== expectedMinor)
      throw new Error('A price changed. Review the updated bag total.');
    return {
      variantId,
      name: item.product.titleTranslations.en,
      option: item.variant.sizeLabel + ' / ' + item.variant.colorName,
      quantity,
      unitMinor: expectedMinor,
    };
  });
  const totalMinor = lines
    .reduce((sum, line) => sum + BigInt(line.quantity) * BigInt(line.unitMinor), 0n)
    .toString();
  const order: DemoOrder = {
    id: input.id,
    market: input.market,
    city: input.address.city.trim(),
    method: input.method,
    lines,
    totalMinor,
    createdAt: new Date().toISOString(),
    status: OrderStatus.PAYMENT_PENDING,
    payment: PaymentStatus.UNPAID,
  };
  const current = getDemoOrders(input.owner);
  const duplicate = current.find((item) => item.id === input.id);
  if (duplicate) return duplicate;
  saveDemoSession(orderKey + input.owner, [order, ...current]);
  return order;
}
