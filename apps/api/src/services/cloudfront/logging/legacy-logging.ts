import type { DistributionConfig } from '@aws-sdk/client-cloudfront';
import { z } from 'zod';
import type { Edit } from '../../shared/merge-edit.js';
import { mergeChanges } from '../merge-changes.js';

export const legacyLoggingFields = {
  isEnabled: z.boolean(),
  /** The domain name of the bucket. Empty while the logging is off. */
  bucket: z.string(),
  prefix: z.string(),
  includesCookies: z.boolean(),
};

/** The standard logging that is a setting of the distribution: "Amazon S3 (Legacy)". */
export type LegacyLoggingSettings = z.output<z.ZodObject<typeof legacyLoggingFields>>;

export function toLegacyLogging({ Logging: logging }: DistributionConfig): LegacyLoggingSettings {
  return {
    isEnabled: logging?.Enabled ?? false,
    bucket: logging?.Bucket ?? '',
    prefix: logging?.Prefix ?? '',
    includesCookies: logging?.IncludeCookies ?? false,
  };
}

/** A prefix belongs to its bucket, so both count as one setting with the switch. */
export function changeLegacyLogging(
  config: DistributionConfig,
  { edited, loaded }: Omit<Edit<LegacyLoggingSettings>, 'current'>,
): DistributionConfig {
  const { isEnabled, bucket, prefix, includesCookies } = mergeChanges(
    'The legacy logging of the distribution',
    { current: toLegacyLogging(config), edited, loaded },
    { groups: [['isEnabled', 'bucket', 'prefix']] },
  );
  return {
    ...config,
    Logging: {
      ...config.Logging,
      Enabled: isEnabled,
      Bucket: bucket,
      Prefix: prefix,
      IncludeCookies: includesCookies,
    },
  };
}
