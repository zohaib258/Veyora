export const storeThemeKey = 'veyora:store-theme';

export const storeThemes = ['light', 'dark', 'system'] as const;
export type StoreTheme = (typeof storeThemes)[number];

export function isStoreTheme(value: unknown): value is StoreTheme {
  return value === 'light' || value === 'dark' || value === 'system';
}

export const storeThemeScript = `try{var t=localStorage.getItem('${storeThemeKey}');if(${JSON.stringify(storeThemes)}.includes(t))document.documentElement.dataset.storeTheme=t}catch{}`;
