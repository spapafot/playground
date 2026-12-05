import type { ResourceLocation, Tag } from '@aws-sdk/client-lightsail';

/** Where a resource lives; Region-wide resources (buckets, key pairs) have the zone "all". */
export interface LightsailLocation {
  regionName: string;
  availabilityZone: string;
}

/** A Lightsail tag; key-only tags have a null value. */
export interface LightsailTag {
  key: string;
  value: string | null;
}

/** A tag as the API accepts it; an empty or missing value makes a key-only tag. */
export interface LightsailTagInput {
  key: string;
  value?: string;
}

export function toIso(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toLocation(
  location: ResourceLocation | undefined,
  region: string,
): LightsailLocation {
  return {
    regionName: location?.regionName ?? region,
    availabilityZone: location?.availabilityZone ?? 'all',
  };
}

export function toTags(tags: Tag[] | undefined): LightsailTag[] {
  return (tags ?? [])
    .filter((tag): tag is Tag & { key: string } => Boolean(tag.key))
    .map((tag) => ({ key: tag.key, value: tag.value ?? null }));
}

export function toSdkTags(tags: readonly LightsailTagInput[] | undefined): Tag[] | undefined {
  if (!tags || tags.length === 0) return undefined;
  return tags.map((tag) => (tag.value ? { key: tag.key, value: tag.value } : { key: tag.key }));
}
