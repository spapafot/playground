import { PutObjectLegalHoldCommand, PutObjectRetentionCommand } from '@aws-sdk/client-s3';
import { z } from 'zod';
import { retentionModeSchema } from '../properties/object-lock.js';
import type { S3Context } from '../s3-context.js';
import { type ObjectRef, toSdkRef } from './object-ref.js';

export const legalHoldSchema = z.object({ enabled: z.boolean() });

export const retentionSchema = z.object({
  /** Null removes the retention. */
  retention: z.object({ mode: retentionModeSchema, retainUntil: z.iso.datetime() }).nullable(),
  /** Needed to shorten or remove a governance mode retention. */
  bypassGovernance: z.boolean().default(false),
});

export type RetentionInput = z.infer<typeof retentionSchema>;

export async function setLegalHold(
  context: S3Context,
  object: ObjectRef,
  enabled: boolean,
): Promise<void> {
  await context.s3().send(
    new PutObjectLegalHoldCommand({
      ...toSdkRef(object),
      LegalHold: { Status: enabled ? 'ON' : 'OFF' },
    }),
  );
}

export async function setRetention(
  context: S3Context,
  object: ObjectRef,
  { retention, bypassGovernance }: RetentionInput,
): Promise<void> {
  await context.s3().send(
    new PutObjectRetentionCommand({
      ...toSdkRef(object),
      Retention: retention
        ? { Mode: retention.mode, RetainUntilDate: new Date(retention.retainUntil) }
        : {},
      BypassGovernanceRetention: bypassGovernance,
    }),
  );
}
