import { PutObjectLegalHoldCommand, PutObjectRetentionCommand } from '@aws-sdk/client-s3';
import { z } from 'zod';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { retentionModeSchema } from '../properties/object-lock.js';
import type { S3Context } from '../s3-context.js';
import { headObject, toRetention } from './object-details.js';
import { type ObjectRef, toSdkRef } from './object-ref.js';

export const legalHoldSchema = z.object({ enabled: z.boolean() });

const objectRetentionSchema = z.object({
  mode: retentionModeSchema,
  retainUntil: z.iso.datetime(),
});

export const retentionSchema = z.object({
  /** Null removes the retention. */
  retention: objectRetentionSchema.nullable(),
  /** Needed to shorten or remove a governance mode retention. */
  bypassGovernance: z.boolean().default(false),
  /** The retention as the page last read it, null for none. */
  loaded: objectRetentionSchema.nullable().optional(),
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
  { retention, bypassGovernance, loaded }: RetentionInput,
): Promise<void> {
  if (loaded !== undefined) {
    const current = toRetention(await headObject(context, object));
    assertLoadedState(`The retention of "${object.key}"`, loaded, current);
  }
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
