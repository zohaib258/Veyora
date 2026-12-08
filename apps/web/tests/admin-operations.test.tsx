// @vitest-environment jsdom

import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LiveInventory } from '../src/components/admin/live-inventory';
import { OrderOperations } from '../src/components/admin/live-orders';

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ apiRequest }));
vi.mock('@/lib/permissions', () => ({ usePermissions: () => ({ can: () => true }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    },
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  apiRequest.mockReset();
});

async function render(node: ReactNode) {
  await act(async () => root.render(node));
}

async function click(label: string) {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) =>
      (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === label,
  );
  expect(button).toBeDefined();
  await act(async () => button?.click());
}

it('paginates the orders table and opens the selected order items', async () => {
  const order = {
    id: 'veyora-order-2',
    currencyCode: 'PKR',
    status: 'CONFIRMED',
    paymentStatus: 'UNPAID',
    marketCode: 'PK',
    totalMinorUnits: '750000',
    createdAt: '2026-12-01T12:00:00.000Z',
  };
  apiRequest.mockImplementation(async (url: string) => {
    if (url.startsWith('/admin/reports')) return { rows: [] };
    if (url === '/admin/orders/' + order.id) {
      return {
        ...order,
        paymentMethod: 'PAY_AT_PICKUP',
        shippingAddress: {
          recipient: 'Sample customer',
          street: 'Test street',
          city: 'Lahore',
          country: 'PK',
        },
        items: [
          { sku: 'VY-TEST-02', title: 'Veyora Twill Shirt', quantity: 1, unitMinorUnits: '750000' },
        ],
      };
    }
    return { total: 26, items: url.endsWith('page=2') ? [order] : [] };
  });
  await render(<OrderOperations revision={0} onOrderCancelled={vi.fn()} />);
  await click('Next page');
  expect(apiRequest).toHaveBeenCalledWith('/admin/orders?page=2');
  await click('View order ' + order.id);
  expect(container.querySelector('dialog[open] table')?.textContent).toContain('VY-TEST-02');
  await click('Close dialog');
  expect(container.querySelector('dialog[open]')).toBeNull();
});

it('requires confirmation and preserves the stock adjustment draft when going back', async () => {
  const balance = {
    id: 'balance-1',
    onHandQuantity: 10,
    reservedQuantity: 2,
    warehouse: { code: 'LHE' },
    variant: { sku: 'VY-TEST-01', colorName: 'Blue', sizeLabel: 'M' },
  };
  apiRequest.mockImplementation(async (url: string) => {
    if (url.endsWith('/summary'))
      return { products: 1, variants: 1, onHand: 10, reserved: 2, available: 8 };
    if (url.endsWith('/adjustments')) return {};
    return { rows: [balance], total: 1, limit: 25 };
  });
  await render(<LiveInventory revision={0} />);
  await click('Adjust stock for VY-TEST-01');
  const quantity = container.querySelector<HTMLInputElement>('#adjust-quantity');
  const reason = container.querySelector<HTMLInputElement>('#adjust-reason');
  expect(quantity).toBeInstanceOf(HTMLInputElement);
  expect(reason).toBeInstanceOf(HTMLInputElement);
  if (!quantity || !reason) throw new Error('Stock adjustment fields are missing');
  quantity.value = '4';
  reason.value = 'Counted delivery';
  await click('Review adjustment');
  expect(apiRequest).not.toHaveBeenCalledWith(
    expect.stringContaining('/adjustments'),
    expect.anything(),
  );
  await click('Back');
  expect(container.querySelector<HTMLInputElement>('#adjust-quantity')?.value).toBe('4');
  expect(container.querySelector<HTMLInputElement>('#adjust-reason')?.value).toBe(
    'Counted delivery',
  );
  await click('Review adjustment');
  await click('Confirm adjustment');
  expect(apiRequest).toHaveBeenCalledWith('/admin/inventory/balance-1/adjustments', {
    method: 'POST',
    body: { delta: 4, reason: 'Counted delivery', requestId: expect.any(String) },
  });
  expect(container.textContent).toContain('Stock adjustment recorded.');
});
