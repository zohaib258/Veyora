const MAX_SIGNED_BIGINT = 9_223_372_036_854_775_807n;

export function isPriceMinorUnitString(value: string): boolean {
  return /^(0|[1-9][0-9]{0,18})$/.test(value) && BigInt(value) <= MAX_SIGNED_BIGINT;
}
