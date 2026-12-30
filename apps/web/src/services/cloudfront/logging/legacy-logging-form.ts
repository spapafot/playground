import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import type { LegacyLogging } from '../cloudfront-types';
import { bucketNameOfDomain } from './log-format';

export interface LegacyLoggingErrors {
  bucket?: string;
}

export function validateLegacyLogging({ bucket }: LegacyLogging): LegacyLoggingErrors {
  return bucket ? {} : { bucket: 'Choose a bucket.' };
}

/** A prefix belongs to its bucket. */
export function reapplyLegacyLogging(
  opened: LegacyLogging,
  current: LegacyLogging,
  reopened: LegacyLogging,
): LegacyLogging {
  return reapplyFields(opened, current, reopened, [['isEnabled', 'bucket', 'prefix']]);
}

export function describeLegacyLogging(values: LegacyLogging): FieldTexts {
  return {
    'S3 bucket': bucketNameOfDomain(values.bucket),
    'Log prefix': values.prefix,
    'Cookie logging': values.includesCookies ? 'On' : 'Off',
  };
}
