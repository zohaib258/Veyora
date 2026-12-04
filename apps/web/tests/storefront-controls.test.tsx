// @vitest-environment jsdom

import { act, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { PasswordInput } from '../src/components/password-input';
import { CampaignSlider } from '../src/components/storefront/campaign-slider';
import { AccountDialog } from '../src/components/storefront/account-dialog';
import { ThemeMenu } from '../src/components/storefront/theme-menu';
import { CatalogueDepartmentFields } from '../src/components/storefront/catalogue-department-fields';
import homepage from '../src/content/homepage.json';
import { storeThemeKey } from '../src/lib/store-theme';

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

it('opens account actions in a modal and restores focus when Escape cancels it', async () => {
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

it('clears the clothing type when switching department and groups the relevant options', async () => {
  const element = await render(
    <CatalogueDepartmentFields category="women" categoryTitle="Women" family="dresses" />,
  );
  const department = element.querySelector<HTMLSelectElement>('select[name="category"]')!;
  const type = element.querySelector<HTMLSelectElement>('select[name="family"]')!;
  expect(type.value).toBe('dresses');
  expect(type.querySelectorAll('optgroup')).toHaveLength(3);
  async function changeDepartment(value: string) {
    await act(async () => {
      department.value = value;
      department.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  await changeDepartment('men');
  expect(type.value).toBe('');
  expect(type.querySelector('option[value="dresses"]')).toBeNull();
  await changeDepartment('accessories');
  expect(element.querySelector('select[name="family"]')).toBeNull();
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
