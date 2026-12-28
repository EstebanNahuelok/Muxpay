/** Amounts travel as decimal strings in asset units; the chain counts in stroops (7 decimals). */

export const DECIMALS = 7;
const UNIT = 10n ** BigInt(DECIMALS);
const AMOUNT = /^\d+(\.\d{1,7})?$/;

export function isAmount(text: string): boolean {
  return AMOUNT.test(text.trim());
}

/**
 * What an amount field shows after a keystroke: digits and one decimal mark (a comma becomes a
 * dot). Anything else is refused and the field keeps what it had, so a number is never altered.
 */
export function typedAmount(next: string, previous: string): string {
  const text = next.replace(",", ".");
  return /^\d*(\.\d{0,7})?$/.test(text) ? text : previous;
}

export function toStroops(amount: string): bigint {
  const text = amount.trim();
  const negative = text.startsWith("-");
  const digits = negative ? text.slice(1) : text;
  if (!AMOUNT.test(digits)) throw new Error(`Not an amount: ${amount}`);
  const [whole, fraction = ""] = digits.split(".");
  const stroops = BigInt(whole) * UNIT + BigInt(fraction.padEnd(DECIMALS, "0"));
  return negative ? -stroops : stroops;
}

export function fromStroops(stroops: bigint): string {
  const absolute = stroops < 0n ? -stroops : stroops;
  const fraction = (absolute % UNIT).toString().padStart(DECIMALS, "0").replace(/0+$/, "");
  const text = fraction ? `${absolute / UNIT}.${fraction}` : `${absolute / UNIT}`;
  return stroops < 0n ? `-${text}` : text;
}

/** Groups thousands and uses the locale's decimal mark, without rounding. */
export function formatAmount(amount: string, locale: string): string {
  const negative = amount.startsWith("-");
  const [whole, fraction] = (negative ? amount.slice(1) : amount).split(".");
  const decimalMark =
    new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";
  const grouped = new Intl.NumberFormat(locale).format(BigInt(whole));
  return `${negative ? "-" : ""}${grouped}${fraction ? decimalMark + fraction : ""}`;
}
