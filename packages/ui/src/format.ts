/** Persian text for numbers. Dates arrive with the Jalali calendar in Phase 6. */

const numbers = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });

/** Replaces Latin digits only. For text that is not a quantity: years, codes, personnel numbers. */
export function toPersianDigits(text: string | number): string {
  return String(text).replace(/\d/g, (digit) => String.fromCharCode(0x06f0 + Number(digit)));
}

/** A quantity, with Persian separators: 1500 → ۱٬۵۰۰ and 7.5 → ۷٫۵ */
export function formatNumber(value: number): string {
  return numbers.format(value);
}

/** A length of time in whole minutes: 252 → ۴:۱۲ */
export function formatDuration(minutes: number): string {
  if (!Number.isInteger(minutes) || minutes < 0) {
    throw new RangeError(`Not a length of time in whole minutes: ${minutes}`);
  }
  return toPersianDigits(`${Math.floor(minutes / 60)}:${pad(minutes % 60)}`);
}

/** Time above or below the required hours: 90 → ‎+۱:۳۰, −15 → ‎−۰:۱۵ */
export function formatBalance(minutes: number): string {
  if (minutes === 0) return formatDuration(0);
  const sign = minutes < 0 ? '−' : '+';
  // Isolated from left to right, because Persian text would move the sign to the other side.
  return `\u2066${sign}${formatDuration(Math.abs(minutes))}\u2069`;
}

/** A time of day in minutes after midnight: 507 → ۰۸:۲۷. Continues past midnight: 1500 → ۰۱:۰۰ */
export function formatClock(minutes: number): string {
  if (!Number.isInteger(minutes) || minutes < 0) {
    throw new RangeError(`Not a time of day in whole minutes: ${minutes}`);
  }
  const ofDay = minutes % 1440;
  return toPersianDigits(`${pad(Math.floor(ofDay / 60))}:${pad(ofDay % 60)}`);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
