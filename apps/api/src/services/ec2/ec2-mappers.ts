import type { Tag } from '@aws-sdk/client-ec2';

const NAME_TAG_KEY = 'Name';

/** A tag as every EC2 DTO carries it. */
export interface Ec2Tag {
  key: string;
  value: string;
}

export function toTags(tags: readonly Tag[] | undefined): Ec2Tag[] {
  return (tags ?? []).map((tag) => ({ key: tag.Key ?? '', value: tag.Value ?? '' }));
}

/** The value of the "Name" tag, which the console shows as the resource name. */
export function nameFromTags(tags: readonly Tag[] | undefined): string | null {
  return tags?.find((tag) => tag.Key === NAME_TAG_KEY)?.Value ?? null;
}

export function toIsoTime(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}
