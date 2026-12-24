import { z } from 'zod';

// EC2 limits: 50 tags per resource, keys up to 128 characters, values up to 256
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;

export const VOLUME_ID_PATTERN = /^vol-[0-9a-f]+$/;
export const SNAPSHOT_ID_PATTERN = /^snap-[0-9a-f]+$/;
export const INSTANCE_ID_PATTERN = /^i-[0-9a-f]+$/;

// The widest EBS limits over all types; the forms check the limits of the chosen type
const MIN_SIZE_GIB = 1;
const MAX_SIZE_GIB = 65_536;
const MIN_IOPS = 100;
const MAX_IOPS = 256_000;
const MIN_THROUGHPUT = 125;
const MAX_THROUGHPUT = 2000;

/** The volume types CreateVolume and ModifyVolume accept, in the console's order. */
export const VOLUME_TYPES = ['gp3', 'gp2', 'io1', 'io2', 'sc1', 'st1', 'standard'] as const;
export type VolumeTypeName = (typeof VOLUME_TYPES)[number];

export const sizeSchema = z.number().int().min(MIN_SIZE_GIB).max(MAX_SIZE_GIB);
export const iopsSchema = z.number().int().min(MIN_IOPS).max(MAX_IOPS);
export const throughputSchema = z.number().int().min(MIN_THROUGHPUT).max(MAX_THROUGHPUT);

export const snapshotIdSchema = z
  .string()
  .regex(SNAPSHOT_ID_PATTERN, 'Expected a snapshot ID such as snap-0123abcd');
export const volumeIdSchema = z
  .string()
  .regex(VOLUME_ID_PATTERN, 'Expected a volume ID such as vol-0123abcd');
export const instanceIdSchema = z
  .string()
  .regex(INSTANCE_ID_PATTERN, 'Expected an instance ID such as i-0123abcd');

/** Tags set at create time, in the shape every EC2 DTO uses. */
export const createTagsSchema = z
  .array(
    z.object({
      key: z.string().min(1).max(MAX_TAG_KEY_LENGTH),
      value: z.string().max(MAX_TAG_VALUE_LENGTH),
    }),
  )
  .max(MAX_TAGS)
  .refine((tags) => new Set(tags.map((tag) => tag.key)).size === tags.length, {
    message: 'Tag keys must be unique',
  })
  .default([]);
