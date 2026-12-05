/** ISO 8601 for a date the SDK parsed; null when the emulator left it out. */
export function toIsoString(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

/** Copies a list the SDK may leave undefined. */
export function listOf<Item>(items: readonly Item[] | undefined): Item[] {
  return items ? [...items] : [];
}

/** Undefined for an empty list, so the emulator applies its defaults instead of refusing []. */
export function nonEmpty<Item>(items: readonly Item[] | undefined): Item[] | undefined {
  return items && items.length > 0 ? [...items] : undefined;
}
