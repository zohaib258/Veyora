export function isMockMode(): boolean {
  return (
    (process.env.NODE_ENV === 'development' &&
      process.env.NEXT_PUBLIC_VEYORA_PREVIEW !== 'false') ||
    process.env.NODE_ENV === 'test'
  );
}

export function requireMockMode(): void {
  if (!isMockMode()) throw new Error('This feature requires a connected Veyora service.');
}
