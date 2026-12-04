export function loginDestination(value: string | null): string {
  const origin = 'https://veyora.invalid';
  if (
    !value?.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    value.includes('\t') ||
    value.includes('\r') ||
    value.includes('\n') ||
    URL.parse(value, origin)?.origin !== origin
  )
    return '/account';
  return value;
}
