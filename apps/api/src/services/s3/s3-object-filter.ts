import type { Tag } from '@aws-sdk/client-s3';
import { z } from 'zod';
import { fromTagSet, tagsSchema, toTagSet } from './s3-common.js';

/**
 * Which objects a configuration applies to: a prefix, tags or both. Intelligent-Tiering,
 * metrics and analytics configurations, lifecycle and replication rules all take this filter.
 */
export const objectFilterSchema = z.object({
  prefix: z.string().default(''),
  tags: tagsSchema.default({}),
});

export type ObjectFilter = z.infer<typeof objectFilterSchema>;

interface SdkFilter {
  Prefix?: string | undefined;
  Tag?: Tag | undefined;
  And?: { Prefix?: string | undefined; Tags?: Tag[] | undefined } | undefined;
}

export function fromSdkFilter(filter: SdkFilter | undefined): ObjectFilter {
  return {
    prefix: filter?.And?.Prefix ?? filter?.Prefix ?? '',
    tags: fromTagSet(filter?.And?.Tags ?? (filter?.Tag ? [filter.Tag] : [])),
  };
}

/** Undefined when nothing is filtered. S3 wants "And" only around more than one condition. */
export function toSdkFilter(filter: ObjectFilter) {
  const tags = toTagSet(filter.tags);
  const [firstTag] = tags;
  if (!firstTag) return filter.prefix ? { Prefix: filter.prefix } : undefined;
  if (tags.length === 1 && !filter.prefix) return { Tag: firstTag };
  return { And: { Prefix: filter.prefix || undefined, Tags: tags } };
}
