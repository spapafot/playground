import type { PublicAccessBlockConfiguration } from '@aws-sdk/client-s3-control';
import { z } from 'zod';

export const publicAccessBlockSchema = z.object({
  blockPublicAcls: z.boolean(),
  ignorePublicAcls: z.boolean(),
  blockPublicPolicy: z.boolean(),
  restrictPublicBuckets: z.boolean(),
});

/** The four Block Public Access settings of an access point or of the account. */
export type PublicAccessBlock = z.infer<typeof publicAccessBlockSchema>;

export function toPublicAccessBlock(
  configuration: PublicAccessBlockConfiguration | undefined,
): PublicAccessBlock {
  return {
    blockPublicAcls: configuration?.BlockPublicAcls ?? false,
    ignorePublicAcls: configuration?.IgnorePublicAcls ?? false,
    blockPublicPolicy: configuration?.BlockPublicPolicy ?? false,
    restrictPublicBuckets: configuration?.RestrictPublicBuckets ?? false,
  };
}

export function toSdkPublicAccessBlock(
  settings: PublicAccessBlock,
): PublicAccessBlockConfiguration {
  return {
    BlockPublicAcls: settings.blockPublicAcls,
    IgnorePublicAcls: settings.ignorePublicAcls,
    BlockPublicPolicy: settings.blockPublicPolicy,
    RestrictPublicBuckets: settings.restrictPublicBuckets,
  };
}
