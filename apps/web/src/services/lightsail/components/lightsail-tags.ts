import type { TagDraft } from '../../../utils/tags';
import type { LightsailTag, LightsailTagInput } from '../lightsail-types';

/** A resource's tags as a map; a key-only tag has an empty value. */
export function toLightsailTagMap(tags: readonly LightsailTag[]): Record<string, string> {
  return Object.fromEntries(tags.map((tag) => [tag.key, tag.value ?? '']));
}

/** What the API takes from editor rows: trimmed keys, and no value for a key-only tag. */
export function toTagInputs(drafts: readonly TagDraft[]): LightsailTagInput[] {
  return drafts.map((draft) => {
    const key = draft.key.trim();
    return draft.value ? { key, value: draft.value } : { key };
  });
}
