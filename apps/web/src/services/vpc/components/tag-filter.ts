import { useMemo } from 'react';

import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

export type WithTagValues<Item> = Item & { tagValues: string };

/**
 * The list rows with every tag as "key: value" text, so the property filter's free text and its
 * "Tag" property match tags, as the console's "Find ... by attribute or tag" placeholders say.
 */
export function useTagFilterRows<Item extends { tags: readonly Ec2Tag[] }>(
  items: readonly Item[] | undefined,
): WithTagValues<Item>[] | undefined {
  return useMemo(
    () =>
      items?.map((item) => ({
        ...item,
        tagValues: item.tags.map((tag) => `${tag.key}: ${tag.value}`).join(', '),
      })),
    [items],
  );
}

/** The "Tag" property of the VPC lists; free text searches it like every ":" property. */
export const TAG_FILTER_PROPERTY = {
  key: 'tagValues',
  propertyLabel: 'Tag',
  groupValuesLabel: 'Tag values',
  operators: [':', '!:', '=', '!='],
};
