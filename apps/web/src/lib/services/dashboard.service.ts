import { CurrencyCode, MarketCode, OrderStatus, PaymentStatus } from '@veyora/types';
import { requireMockMode } from '@/lib/mock-mode';

const day = 86_400_000;

const orders =
  process.env.NODE_ENV === 'production'
    ? []
    : ([
        [
          1,
          'Ayesha Khan',
          MarketCode.PK,
          CurrencyCode.PKR,
          '1285000',
          OrderStatus.PROCESSING,
          PaymentStatus.PAID,
        ],
        [
          2,
          'Oliver Wilson',
          MarketCode.GB,
          CurrencyCode.GBP,
          '8900',
          OrderStatus.SHIPPED,
          PaymentStatus.PAID,
        ],
        [
          4,
          'Ayesha Khan',
          MarketCode.PK,
          CurrencyCode.PKR,
          '720000',
          OrderStatus.DELIVERED,
          PaymentStatus.PAID,
        ],
        [
          6,
          'Noor Ali',
          MarketCode.AE,
          CurrencyCode.AED,
          '31000',
          OrderStatus.PAYMENT_PENDING,
          PaymentStatus.PENDING_CUSTOMER,
        ],
        [
          12,
          'Maya Patel',
          MarketCode.US,
          CurrencyCode.USD,
          '14500',
          OrderStatus.DELIVERED,
          PaymentStatus.PAID,
        ],
        [
          18,
          'Sara Ahmed',
          MarketCode.SA,
          CurrencyCode.SAR,
          '27500',
          OrderStatus.CANCELLED,
          PaymentStatus.CANCELLED,
        ],
        [
          42,
          'Emma Weber',
          MarketCode.DE,
          CurrencyCode.EUR,
          '9900',
          OrderStatus.DELIVERED,
          PaymentStatus.PAID,
        ],
        [
          102,
          'Noor Ali',
          MarketCode.AE,
          CurrencyCode.AED,
          '19500',
          OrderStatus.DELIVERED,
          PaymentStatus.PAID,
        ],
      ] as const);

export function inDashboardRange(date: string, days: number, now = Date.now()): boolean {
  const time = Date.parse(date);
  return time <= now && time >= now - days * day;
}

export async function getCommerceOverview(days: number, now = Date.now()) {
  requireMockMode();
  const selected = orders
    .map(([age, customer, market, currency, amount, status, payment], index) => ({
      id: `DEMO-${1048 - index}`,
      createdAt: new Date(now - age * day).toISOString(),
      customer,
      market,
      currency,
      amount,
      status,
      payment,
    }))
    .filter((order) => inDashboardRange(order.createdAt, days, now));

  const revenue = new Map<CurrencyCode, bigint>();
  const orderCounts = new Map<OrderStatus, number>();
  for (const order of selected) {
    orderCounts.set(order.status, (orderCounts.get(order.status) ?? 0) + 1);
    if (order.payment === PaymentStatus.PAID) {
      revenue.set(order.currency, (revenue.get(order.currency) ?? 0n) + BigInt(order.amount));
    }
  }
  return {
    orders: selected,
    orderCounts: [...orderCounts],
    purchasingCustomers: new Set(selected.map((order) => order.customer)).size,
    paidOrders: selected.filter((order) => order.payment === PaymentStatus.PAID).length,
    revenue: [...revenue].map(([currency, total]) => ({ currency, total: total.toString() })),
  };
}
