import {
  GetObjectLockConfigurationCommand,
  PutObjectLockConfigurationCommand,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { readSetting } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';

export const retentionModeSchema = z.enum(['GOVERNANCE', 'COMPLIANCE']);

const defaultRetentionSchema = z.object({
  mode: retentionModeSchema,
  period: z.number().int().positive(),
  unit: z.enum(['days', 'years']),
});

export type DefaultRetention = z.infer<typeof defaultRetentionSchema>;

/** Object Lock can't be turned off again, so saving always means "enabled". */
export const objectLockSchema = z.object({
  defaultRetention: defaultRetentionSchema.nullable(),
  /** The default retention as the page last read it, null for none. */
  loaded: defaultRetentionSchema.nullable().optional(),
});

export interface BucketObjectLock {
  enabled: boolean;
  /** Applied to new objects that bring no retention of their own. */
  defaultRetention: DefaultRetention | null;
}

export async function getObjectLock(context: S3Context, bucket: string): Promise<BucketObjectLock> {
  const response = await context
    .s3()
    .send(new GetObjectLockConfigurationCommand({ Bucket: bucket }));
  const configuration = response.ObjectLockConfiguration;
  const retention = configuration?.Rule?.DefaultRetention;
  return {
    enabled: configuration?.ObjectLockEnabled === 'Enabled',
    defaultRetention: retention?.Mode
      ? {
          mode: retention.Mode,
          period: retention.Years ?? retention.Days ?? 0,
          unit: retention.Years ? 'years' : 'days',
        }
      : null,
  };
}

export async function setObjectLock(
  context: S3Context,
  bucket: string,
  defaultRetention: DefaultRetention | null,
  loaded?: DefaultRetention | null,
): Promise<void> {
  if (loaded !== undefined) {
    const current = await readSetting(() => getObjectLock(context, bucket));
    assertLoadedState(
      `The default retention of the bucket "${bucket}"`,
      loaded,
      current?.defaultRetention ?? null,
    );
  }
  await context.s3().send(
    new PutObjectLockConfigurationCommand({
      Bucket: bucket,
      ObjectLockConfiguration: {
        ObjectLockEnabled: 'Enabled',
        Rule: defaultRetention
          ? {
              DefaultRetention: {
                Mode: defaultRetention.mode,
                Days: defaultRetention.unit === 'days' ? defaultRetention.period : undefined,
                Years: defaultRetention.unit === 'years' ? defaultRetention.period : undefined,
              },
            }
          : undefined,
      },
    }),
  );
}
