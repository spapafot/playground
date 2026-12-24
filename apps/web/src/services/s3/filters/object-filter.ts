import { fromTagMap, type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import type { ObjectFilter } from '../s3-types';

/** Which objects a configuration applies to, while it is edited. */
export interface ObjectFilterDraft {
  appliesToAll: boolean;
  prefix: string;
  tags: TagDraft[];
}

export const MATCH_ALL_OBJECTS: ObjectFilterDraft = { appliesToAll: true, prefix: '', tags: [] };

export function isEmptyFilter(filter: ObjectFilter): boolean {
  return !filter.prefix && Object.keys(filter.tags).length === 0;
}

export function toObjectFilterDraft(filter: ObjectFilter): ObjectFilterDraft {
  return {
    appliesToAll: isEmptyFilter(filter),
    prefix: filter.prefix,
    tags: fromTagMap(filter.tags),
  };
}

export function toObjectFilter(draft: ObjectFilterDraft): ObjectFilter {
  if (draft.appliesToAll) return { prefix: '', tags: {} };
  return { prefix: draft.prefix, tags: toTagMap(draft.tags) };
}

/** Why the filter can't be saved, or null. hasOtherCondition is set for an object size, say. */
export function getObjectFilterError(
  draft: ObjectFilterDraft,
  hasOtherCondition = false,
): string | null {
  if (draft.appliesToAll) return null;
  if (validateTags(draft.tags).some((error) => error !== null)) {
    return 'Every tag needs a key of its own.';
  }
  if (hasOtherCondition || !isEmptyFilter(toObjectFilter(draft))) return null;
  return 'Enter a prefix or add at least one tag.';
}

export function accessPointNameOf(arn: string): string {
  return arn.slice(arn.lastIndexOf('/') + 1);
}

/**
 * One line per condition, for tables and summaries. Only a request metrics filter can have an
 * access point.
 */
export function describeObjectFilter(
  filter: ObjectFilter,
  accessPointArn: string | null = null,
): string[] {
  const lines = [
    ...(accessPointArn ? [`Access point: ${accessPointNameOf(accessPointArn)}`] : []),
    ...(filter.prefix ? [`Prefix: ${filter.prefix}`] : []),
    ...Object.entries(filter.tags).map(([key, value]) => `Tag: ${key}=${value}`),
  ];
  return lines.length > 0 ? lines : ['Entire bucket'];
}
