import { Permission } from '@veyora/types';
import { beforeEach, expect, it, vi } from 'vitest';
import { getAdminNotifications } from '../src/lib/services/admin-notifications.service';

const services = vi.hoisted(() => ({ request: vi.fn(), invitations: vi.fn() }));
vi.mock('../src/lib/mock-mode', () => ({ isMockMode: () => false }));
vi.mock('../src/lib/api', () => ({ apiRequest: services.request }));
vi.mock('../src/lib/services/staff.service', () => ({ getInvitations: services.invitations }));

beforeEach(() => {
  services.request.mockReset();
  services.invitations.mockReset();
});

it('fetches only the operational counts allowed by the current permissions', async () => {
  services.request.mockResolvedValue({ unavailableBalances: 2 });
  expect(await getAdminNotifications(new Set([Permission.INVENTORY_READ]))).toEqual([
    {
      kind: 'stock',
      href: '/admin#warehouse-balances',
      title: '2 warehouse balances with no available stock',
    },
  ]);
  expect(services.request).toHaveBeenCalledExactlyOnceWith('/admin/inventory/summary');
  expect(services.invitations).not.toHaveBeenCalled();
});

it('omits empty categories and links the confirmed order count to the live table', async () => {
  services.request.mockResolvedValue({ total: 3 });
  services.invitations.mockResolvedValue({ total: 0 });
  expect(
    await getAdminNotifications(new Set([Permission.ORDERS_READ, Permission.USERS_MANAGE])),
  ).toEqual([{ kind: 'orders', href: '/admin#recent-orders', title: '3 confirmed orders' }]);
  expect(services.invitations).toHaveBeenCalledWith({ status: 'PENDING', limit: 1 });
});
