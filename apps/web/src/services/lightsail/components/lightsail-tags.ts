import type { TagDraft } from '../../../utils/tags';
import type { LightsailTag, LightsailTagInput } from '../lightsail-types';

/** Editor rows for a resource's tags; a key-only tag becomes a row with an empty value. */
export function toTagDrafts(tags: readonly LightsailTag[]): TagDraft[] {
  return tags.map((tag) => ({ key: tag.key, value: tag.value ?? '' }));
}

/** What the API takes from editor rows: trimmed keys, and no value for a key-only tag. */
export function toTagInputs(drafts: readonly TagDraft[]): LightsailTagInput[] {
  return drafts.map((draft) => {
    const key = draft.key.trim();
    return draft.value ? { key, value: draft.value } : { key };
  });
}

/** The keys a save removes: those the resource had and the rows no longer hold. */
export function removedTagKeys(
  previous: readonly LightsailTag[],
  drafts: readonly TagDraft[],
): string[] {
  const kept = new Set(drafts.map((draft) => draft.key.trim()));
  return previous.map((tag) => tag.key).filter((key) => !kept.has(key));
}
