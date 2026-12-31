/** The width of some days in a row with the given number of days. */
export function getDaysWidth(days: number, columns: number): string {
  return `${(days / columns * 100).toFixed(6)}%`;
}
