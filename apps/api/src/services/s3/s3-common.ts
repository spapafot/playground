import type { Tag } from '@aws-sdk/client-s3';
import { z } from 'zod';
import { toApiError } from '../../emulator/errors.js';

// S3 reports "this setting was never configured" as an error rather than an empty response
const NOT_CONFIGURED_ERROR_NAMES = new Set([
  'NoSuchTagSet',
  'ServerSideEncryptionConfigurationNotFoundError',
  'ObjectLockConfigurationNotFoundError',
  'NoSuchPublicAccessBlockConfiguration',
  'NoSuchBucketPolicy',
  'OwnershipControlsNotFoundError',
  'NoSuchCORSConfiguration',
  'NoSuchWebsiteConfiguration',
  'MetadataConfigurationNotFound',
]);

const BUCKET_ARN_PREFIX = 'arn:aws:s3:::';

export type TagMap = Record<string, string>;

/** One independently loaded part of a page, so one unsupported call does not fail the rest. */
export type Section<Value> =
  { status: 'ok'; value: Value } | { status: 'unsupported' } | { status: 'error'; message: string };

export const tagsSchema = z.record(z.string().min(1), z.string());

/**
 * Loads one section. A missing bucket still fails the whole request so the page can show
 * "not found" instead of several broken sections.
 */
export async function loadSection<Value>(
  load: () => Promise<Value>,
  notConfiguredValue: Value,
): Promise<Section<Value>> {
  try {
    return { status: 'ok', value: await load() };
  } catch (error) {
    const apiError = toApiError(error);
    if (apiError.code === 'NoSuchBucket' || apiError.code === 'EMULATOR_UNREACHABLE') {
      throw error;
    }
    if (NOT_CONFIGURED_ERROR_NAMES.has(apiError.code)) {
      return { status: 'ok', value: notConfiguredValue };
    }
    if (apiError.code === 'UNSUPPORTED') return { status: 'unsupported' };
    return { status: 'error', message: apiError.message };
  }
}

/** Reads one setting that S3 keeps apart; null when it was never configured. */
export async function readSetting<Value>(read: () => Promise<Value>): Promise<Value | null> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof Error && NOT_CONFIGURED_ERROR_NAMES.has(error.name)) return null;
    throw error;
  }
}

export function isAwsError(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}

export function toBucketArn(bucket: string): string {
  return `${BUCKET_ARN_PREFIX}${bucket}`;
}

/** The bucket's name in its ARN; empty when there is no ARN. */
export function fromBucketArn(arn: string | undefined): string {
  return arn?.slice(arn.lastIndexOf(':') + 1) ?? '';
}

export function fromTagSet(tagSet: Tag[] | undefined): TagMap {
  const tags: TagMap = {};
  for (const tag of tagSet ?? []) {
    if (tag.Key !== undefined) tags[tag.Key] = tag.Value ?? '';
  }
  return tags;
}

export function toTagSet(tags: TagMap): { Key: string; Value: string }[] {
  return Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
}

/** Names of Intelligent-Tiering, metrics, analytics and inventory configurations. */
export const configurationNameSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9_.-]{1,64}$/,
    'Use up to 64 letters, numbers, periods, underscores and hyphens',
  );
