// @vitest-environment jsdom

import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { StaffGreeting } from '../src/components/admin/staff-greeting';
import { AdminShell } from '../src/components/admin/admin-shell';

const session = vi.hoisted(() => ({ logout: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/admin',
  useRouter: () => ({ replace: session.replace }),
}));
vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: { firstName: 'Amina', lastName: 'Khan' },
    logout: session.logout,
    isAdminPreview: false,
  }),
}));
vi.mock('@/lib/permissions', () => ({
  usePermissions: () => ({ permissions: new Set(), can: () => true, canAny: () => true }),
}));
vi.mock('@/lib/services/admin-notifications.service', () => ({
  getAdminNotifications: async () => [],
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: ReturnType<typeof createRoot> | undefined;
let container: HTMLDivElement | undefined;

async function render(node: ReactNode) {
  const element = document.createElement('div');
  document.body.append(element);
  container = element;
  root = createRoot(element);
  await act(async () => root?.render(node));
  return element;
}

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it('greets the signed-in staff member using the local hour and updates as time changes', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 8, 11, 59, 45));
  const view = await render(<StaffGreeting />);
  expect(view.textContent).toContain('Good morning, Amina');
  await act(() => vi.advanceTimersByTime(30_000));
  expect(view.textContent).toContain('Good afternoon, Amina');
  vi.setSystemTime(new Date(2026, 11, 8, 19));
  await act(() => window.dispatchEvent(new Event('focus')));
  expect(view.textContent).toContain('Good evening, Amina');
  expect(view.querySelector('time')?.dateTime).toBe(new Date(2026, 11, 8, 19).toISOString());
});

it('keeps the staff session on cancel and signs out only after confirmation', async () => {
  const showModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  const closeModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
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
  try {
    const view = await render(<AdminShell>Staff dashboard</AdminShell>);
    async function click(label: string, scope: ParentNode = view) {
      const button = Array.from(scope.querySelectorAll('button')).find(
        (element) => element.textContent?.trim() === label,
      );
      expect(button).toBeDefined();
      await act(async () => button?.click());
    }
    await click('Sign out');
    const dialog = view.querySelector('dialog[open]');
    expect(dialog?.textContent).toContain('Are you sure you want to sign out?');
    await click('Cancel', dialog ?? view);
    expect(session.logout).not.toHaveBeenCalled();
    expect(view.querySelector('dialog[open]')).toBeNull();
    await click('Sign out');
    await click('Sign out', view.querySelector('dialog[open]') ?? view);
    expect(session.logout).toHaveBeenCalledTimes(1);
    expect(session.replace).toHaveBeenCalledWith('/staff/sign-in');
  } finally {
    await act(async () => root?.unmount());
    root = undefined;
    if (showModal) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', showModal);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    if (closeModal) Object.defineProperty(HTMLDialogElement.prototype, 'close', closeModal);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  }
});
