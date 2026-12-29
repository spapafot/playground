import { MAX_TAG_COUNT } from '../../utils/tags';

/** The hint under "Add new tag" as the ACM console words it. */
export function tagLimitText(remainingTags: number): string {
  if (remainingTags === MAX_TAG_COUNT) return `You can add up to ${MAX_TAG_COUNT} tags.`;
  return `You can add up to ${remainingTags} more tag${remainingTags === 1 ? '' : 's'}.`;
}
