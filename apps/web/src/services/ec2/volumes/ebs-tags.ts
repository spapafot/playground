import { MAX_TAG_COUNT, validateTags, type TagDraft } from '../../../utils/tags';
import type { Ec2Tag } from '../shared/ec2-shared-types';

/** EC2 accepts tag keys of up to 128 characters. */
const MAX_KEY_LENGTH = 128;

/** One entry per row: the key error, or null. */
export function validateEc2TagDrafts(tags: TagDraft[]): Array<string | null> {
  return validateTags(tags).map((error, index) => {
    if (error) return error;
    const key = tags[index]?.key.trim() ?? '';
    return key.length > MAX_KEY_LENGTH ? `Keys can have up to ${MAX_KEY_LENGTH} characters.` : null;
  });
}

export function toEc2Tags(tags: TagDraft[]): Ec2Tag[] {
  return tags.map((tag) => ({ key: tag.key.trim(), value: tag.value }));
}

/** The create forms' hint under "Add new tag", as captured: "You can add up to 50 tags." */
export function createFormTagsHint(remainingTags: number): string {
  return remainingTags === MAX_TAG_COUNT
    ? `You can add up to ${MAX_TAG_COUNT} tags.`
    : `You can add up to ${remainingTags} more tags.`;
}

export const TAGS_DESCRIPTION =
  'A tag is a label that you assign to an AWS resource. Each tag consists of a key and an optional value. You can use tags to search and filter your resources or track your AWS costs.';
