import type { Tag, TagSpecification, ResourceType } from '@aws-sdk/client-ec2';
import type { Ec2Tag } from '../ec2/ec2-mappers.js';

export const NAME_TAG_KEY = 'Name';

/**
 * The tags of a create form: the Name tag from the name field first, then the other tags. A
 * Name tag in the list loses to a non-empty name field. Shared by the subnet, route table and
 * internet gateway creates.
 */
export function tagsWithName(name: string | undefined, tags: readonly Ec2Tag[]): Tag[] {
  const trimmedName = name?.trim();
  const otherTags = trimmedName ? tags.filter((tag) => tag.key !== NAME_TAG_KEY) : tags;
  return [
    ...(trimmedName ? [{ Key: NAME_TAG_KEY, Value: trimmedName }] : []),
    ...otherTags.map((tag) => ({ Key: tag.key, Value: tag.value })),
  ];
}

/** TagSpecifications for a create call, or undefined when there are no tags. */
export function nameTagSpecifications(
  resourceType: ResourceType,
  name: string | undefined,
  tags: readonly Ec2Tag[],
): TagSpecification[] | undefined {
  const allTags = tagsWithName(name, tags);
  return allTags.length > 0 ? [{ ResourceType: resourceType, Tags: allTags }] : undefined;
}
