import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import type { LegacyLogging } from '../cloudfront-types';
import { bucketNameOfDomain } from './log-format';

export interface LegacyLoggingErrors {
  bucket?: string;
}

export function validateLegacyLogging({ bucket }: LegacyLogging): LegacyLoggingErrors {
  return bucket ? {} : { bucket: 'Choose a bucket.' };
}

/**
 * A prefix belongs to its bucket. When the logging was switched off elsewhere, there is no bucket
 * to take over, and the next save switches it on again.
 */
export function reapplyLegacyLogging(
  opened: LegacyLogging,
  current: LegacyLogging,
  reopened: LegacyLogging,
): LegacyLogging {
  const { bucket, prefix } = current;
  return {
    ...reapplyFields(opened, current, reopened, [['bucket', 'prefix']]),
    ...(!reopened.isEnabled && { bucket, prefix }),
    isEnabled: true,
  };
}

export function describeLegacyLogging(values: LegacyLogging): FieldTexts {
  return {
    'Legacy logging': values.isEnabled ? 'On' : 'Off',
    'S3 bucket': bucketNameOfDomain(values.bucket),
    'Log prefix': values.prefix,
    'Cookie logging': values.includesCookies ? 'On' : 'Off',
  };
}
