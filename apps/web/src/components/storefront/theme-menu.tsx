'use client';

import { useEffect, useRef, useState } from 'react';
import { isStoreTheme, storeThemeKey, storeThemes, type StoreTheme } from '@/lib/store-theme';

export function ThemeMenu() {
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const [theme, setTheme] = useState<StoreTheme>('system');

  useEffect(() => {
    const current = document.documentElement.dataset.storeTheme;
    if (isStoreTheme(current)) setTheme(current);
    function onStorage(event: StorageEvent) {
      if (event.key !== storeThemeKey && event.key !== null) return;
      const next = isStoreTheme(event.newValue) ? event.newValue : 'system';
      document.documentElement.dataset.storeTheme = next;
      setTheme(next);
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  function select(next: StoreTheme) {
    document.documentElement.dataset.storeTheme = next;
    setTheme(next);
    try {
      window.localStorage.setItem(storeThemeKey, next);
    } catch {
      // The selected theme still applies for this page when storage is restricted.
    }
    if (menu.current) menu.current.open = false;
    trigger.current?.focus();
  }

  return (
    <details
      ref={menu}
      className="store-theme-menu"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.currentTarget.open = false;
          trigger.current?.focus();
        }
      }}
    >
      <summary ref={trigger} aria-label={`Colour theme, ${theme}`} title="Colour theme">
        <svg
          viewBox="0 0 24 24"
          width="19"
          height="19"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" />
        </svg>
      </summary>
      <div className="store-theme-options" role="group" aria-label="Choose a colour theme">
        {storeThemes.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={theme === option}
            onClick={() => select(option)}
          >
            {option}
          </button>
        ))}
      </div>
    </details>
  );
}
