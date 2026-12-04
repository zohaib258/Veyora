// @vitest-environment jsdom

import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { PasswordInput } from '../src/components/password-input';
import { CampaignSlider } from '../src/components/storefront/campaign-slider';
import homepage from '../src/content/homepage.json';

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
  vi.unstubAllGlobals();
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
