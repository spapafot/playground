/** One CSV line; values with commas, quotes or line breaks are quoted. */
export function toCsvLine(values: readonly string[]): string {
  return values
    .map((value) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value))
    .join(',');
}
