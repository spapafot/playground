/** An SDK date as an ISO string; missing or invalid dates are null. */
export function toIsoString(date: Date | undefined): string | null {
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** An empty string from the API is a missing value. */
export function textOrNull(value: string | undefined): string | null {
  return value ? value : null;
}
