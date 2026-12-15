// @vitest-environment jsdom

import { act, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { PasswordInput } from '../src/components/password-input';
import { CampaignSlider } from '../src/components/storefront/campaign-slider';
import { AccountDialog } from '../src/components/storefront/account-dialog';
import { ThemeMenu } from '../src/components/storefront/theme-menu';
import { DepartmentClothingLinks } from '../src/components/storefront/department-clothing-links';
import AccountPage from '../src/app/account/page';
import { AccountCenter } from '../src/components/storefront/account-center';
import { LiveAccount } from '../src/components/storefront/live-account';
import { SupportChat } from '../src/components/storefront/support-chat';
import homepage from '../src/content/homepage.json';
import { storeThemeKey } from '../src/lib/store-theme';

const account = vi.hoisted(() => ({
  logout: vi.fn(),
  request: vi.fn(),
  router: { replace: vi.fn(), push: vi.fn() },
}));

vi.mock('next/navigation', () => ({ useRouter: () => account.router }));
vi.mock('../src/lib/auth-context', () => ({
  useAuth: () => ({
    user: {
      firstName: 'Test',
      lastName: 'Customer',
      email: 'customer@example.test',
      isEmailVerified: true,
      mfaEnabled: true,
      roles: ['CUSTOMER'],
    },
    status: 'authenticated',
    isAdminPreview: false,
    logout: account.logout,
  }),
}));
vi.mock('../src/lib/api', () => ({
  ApiError: Error,
  apiRequest: account.request,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: ReturnType<typeof createRoot> | undefined;
let container: HTMLDivElement | undefined;

async function render(content: ReactNode) {
  const element = document.createElement('div');
  container = element;
  document.body.append(element);
  root = createRoot(element);
  await act(async () => root?.render(content));
  return element;
}

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  root = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.storeTheme;
});

function installDialogFixture() {
  const showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  const createElement = document.createElement.bind(document);
  const mock = vi.spyOn(document, 'createElement');
  mock.mockImplementation((tag, options) => {
    const element = createElement(tag, options);
    if (element instanceof HTMLDialogElement) {
      element.showModal = showModal;
      element.close = () => {
        element.open = false;
      };
    }
    return element;
  });
  return showModal;
}

it('opens account actions in a modal and restores focus when Escape cancels it', async () => {
  const showModal = installDialogFixture();
  function AccountAction() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Sign out
        </button>
        {open && (
          <AccountDialog title="Sign out?" onDismiss={() => setOpen(false)}>
            <p>Are you sure?</p>
          </AccountDialog>
        )}
      </>
    );
  }
  const element = await render(<AccountAction />);
  const trigger = element.querySelector('button')!;
  trigger.focus();
  await act(async () => trigger.click());
  const dialog = element.querySelector('dialog')!;
  expect(showModal).toHaveBeenCalledOnce();
  expect(dialog.open).toBe(true);
  expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent).toBe(
    'Sign out?',
  );
  dialog.querySelector('button')?.focus();
  await act(async () =>
    dialog.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true })),
  );
  expect(element.querySelector('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('opens security actions for a signed-in customer fixture and cancels sign-out', async () => {
  installDialogFixture();
  account.request.mockResolvedValueOnce([
    {
      id: 'test-session',
      isCurrent: true,
      ipAddress: null,
      createdAt: '2026-12-04T00:00:00Z',
      lastUsedAt: null,
      userAgent: null,
    },
  ]);
  const element = await render(<AccountCenter profile={<h2>Personal details</h2>} />);
  async function click(label: string, within: ParentNode = element) {
    const button = Array.from(within.querySelectorAll('button')).find(
      (entry) => entry.textContent?.trim() === label || entry.getAttribute('aria-label') === label,
    );
    expect(button, label).toBeDefined();
    await act(async () => button?.click());
  }
  await click('Change password');
  let dialog = element.querySelector('dialog')!;
  expect(dialog.querySelectorAll('input[type="password"]')).toHaveLength(3);
  await click('Close dialog', dialog);
  await click('Active sessions');
  dialog = element.querySelector('dialog')!;
  expect(account.request).toHaveBeenCalledWith('/auth/sessions');
  expect(dialog.textContent).toContain('This device');
  await click('Close dialog', dialog);
  await click('Two-factor authentication');
  dialog = element.querySelector('dialog')!;
  expect(dialog.textContent).toContain('Status: Enabled');
  await click('Close dialog', dialog);
  await click('Sign out');
  dialog = element.querySelector('dialog')!;
  expect(dialog.textContent).toContain('Are you sure');
  await click('Stay signed in', dialog);
  expect(element.querySelector('dialog')).toBeNull();
  expect(account.logout).not.toHaveBeenCalled();
});

it('keeps security out of the account overview and links to Profile', async () => {
  const element = await render(<AccountPage />);
  expect(element.querySelector('a[href="/account/profile"]')?.textContent).toContain('Profile');
  expect(element.textContent).not.toContain('Change password');
  expect(element.querySelector('a[href="/orders"]')).not.toBeNull();
});

it('keeps the address form collapsed until requested and labels each field', async () => {
  account.request.mockResolvedValueOnce([]);
  const element = await render(<LiveAccount addresses />);
  expect(element.querySelector('form')).toBeNull();
  const add = [...element.querySelectorAll('button')].find(
    (button) => button.textContent === 'Add address',
  );
  expect(add).toBeDefined();
  await act(async () => add?.click());
  expect(element.querySelector('input[name="phoneNumber"]')?.getAttribute('type')).toBe('tel');
  expect(
    element.querySelector<HTMLInputElement>('input[name="addressLine1"]')?.labels?.[0]?.textContent,
  ).toContain('Street address');
  const cancel = [...element.querySelectorAll('button')].find(
    (button) => button.textContent === 'Cancel',
  );
  await act(async () => cancel?.click());
  expect(element.querySelector('form')).toBeNull();
  expect(account.request).toHaveBeenCalledExactlyOnceWith('/customer/addresses');
});

it('opens the docked assistant and displays a reply from the assistant API', async () => {
  account.request.mockResolvedValueOnce({ reply: 'Orders ship from Lahore.' });
  const element = await render(<SupportChat />);
  const chat = element.querySelector('button');
  await act(async () => chat?.click());
  const delivery = [...element.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    (button) => button.textContent === 'How does delivery work?',
  );
  expect(delivery).toBeDefined();
  await act(async () => delivery?.click());
  expect(account.request).toHaveBeenCalledWith('/storefront/shopping-assistant', {
    method: 'POST',
    auth: false,
    body: { messages: [{ role: 'user', content: 'How does delivery work?' }] },
  });
  expect(element.querySelector('[role="log"]')?.textContent).toContain('Orders ship from Lahore');
  expect(element.querySelector('[role="dialog"] a[href="/contact"]')).not.toBeNull();
  element.querySelector('input')?.blur();
  await act(async () =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
  );
  expect(element.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(chat);
  await act(async () => chat?.click());
  await act(async () =>
    element.querySelector<HTMLButtonElement>('[aria-label="Close assistant"]')?.click(),
  );
  expect(element.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(chat);
});

it('shows the active storefront theme and persists a new preference', async () => {
  const setItem = vi.fn();
  vi.stubGlobal('localStorage', { setItem });
  document.documentElement.dataset.storeTheme = 'dark';
  const element = await render(<ThemeMenu />);
  const menu = element.querySelector('details')!;
  await act(async () => {
    menu.open = true;
  });
  const buttons = Array.from(element.querySelectorAll('button'));
  expect(
    buttons.find((button) => button.textContent === 'dark')?.getAttribute('aria-pressed'),
  ).toBe('true');
  await act(async () => buttons.find((button) => button.textContent === 'light')?.click());
  expect(document.documentElement.dataset.storeTheme).toBe('light');
  expect(setItem).toHaveBeenCalledWith(storeThemeKey, 'light');
  expect(menu.open).toBe(false);
});

it('links directly to clothing types and preserves filters while clearing pagination', async () => {
  const element = await render(
    <DepartmentClothingLinks
      department="women"
      search={new URLSearchParams('category=women&family=dresses&market=PK&page=3')}
    />,
  );
  expect(element.querySelector('[aria-current="page"]')?.textContent).toBe('Dresses & skirts');
  expect(element.querySelector('a[href*="family=jeans"]')?.getAttribute('href')).toBe(
    '/shop?category=women&family=jeans&market=PK',
  );
  expect(element.querySelector('select')).toBeNull();
});

it('toggles visibility without submitting the form or changing the field value', async () => {
  const submit = vi.fn();
  const element = await render(
    <form onSubmit={submit}>
      <PasswordInput defaultValue="fixture-value" />
    </form>,
  );
  const toggle = element.querySelector('button')!;
  const input = element.querySelector('input')!;
  expect(input.type).toBe('password');
  await act(async () => toggle.click());
  expect(input.type).toBe('text');
  expect(toggle.getAttribute('aria-label')).toBe('Hide password');
  await act(async () => toggle.click());
  expect(input.type).toBe('password');
  expect(input.value).toBe('fixture-value');
  expect(submit).not.toHaveBeenCalled();
});

it('moves the hero copy, product link and photo together with reduced motion enabled', async () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  const [first, second] = homepage.campaigns;
  const element = await render(<CampaignSlider campaigns={[first!, second!]} />);
  expect(element.textContent).toContain(first!.title);
  expect(element.querySelector('img')?.getAttribute('src')).toBe(first!.image);
  expect(element.querySelector('a')?.getAttribute('href')).toBe(first!.href);
  await act(async () =>
    element
      .querySelector('section')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })),
  );
  expect(element.textContent).toContain(second!.title);
  expect(element.querySelector('img')?.getAttribute('src')).toBe(second!.image);
  expect(element.querySelector('a')?.getAttribute('href')).toBe(second!.href);
  expect(element.textContent).not.toContain('Pause');
});
