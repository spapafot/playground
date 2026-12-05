import type { Tag } from '@aws-sdk/client-bedrock';

/** An SDK date as an ISO string; missing or invalid dates are null. */
export function toIsoString(date: Date | undefined): string | null {
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** An empty string from the API is a missing value. */
export function textOrNull(value: string | undefined): string | null {
  return value ? value : null;
}

export function fromBedrockTags(tags: Tag[] | undefined): Record<string, string> {
  return Object.fromEntries((tags ?? []).map((tag) => [tag.key ?? '', tag.value ?? '']));
}

export function toBedrockTags(tags: Record<string, string> | undefined): Tag[] {
  return Object.entries(tags ?? {}).map(([key, value]) => ({ key, value }));
}

/** The keys to untag and the tags to (re)write to turn the current tag set into the next one. */
export function diffTags(
  current: Record<string, string>,
  next: Record<string, string>,
): { removedKeys: string[]; changedTags: Tag[] } {
  return {
    removedKeys: Object.keys(current).filter((key) => !(key in next)),
    changedTags: toBedrockTags(
      Object.fromEntries(Object.entries(next).filter(([key, value]) => current[key] !== value)),
    ),
  };
}
