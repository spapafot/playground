import { errorsOfChanges } from '../../../utils/edited-form';
import type { OriginGroup } from '../cloudfront-types';

const MAX_NAME_LENGTH = 128;

/** The answers of the primary origin that CloudFront can fail over from. */
export const FAILOVER_STATUS_CODES = [400, 403, 404, 416, 429, 500, 502, 503, 504];

export interface OriginGroupValues {
  name: string;
  primaryId: string;
  secondaryId: string;
  statusCodes: number[];
}

export type OriginGroupErrors = Partial<Record<keyof OriginGroupValues, string>>;

export function toOriginGroupValues(group: OriginGroup | undefined): OriginGroupValues {
  return {
    name: group?.id ?? '',
    primaryId: group?.originIds[0] ?? '',
    secondaryId: group?.originIds[1] ?? '',
    statusCodes: group?.statusCodes ?? [],
  };
}

export function fromOriginGroupValues(values: OriginGroupValues): OriginGroup {
  return {
    id: values.name.trim(),
    originIds: [values.primaryId, values.secondaryId],
    statusCodes: values.statusCodes,
  };
}

export function validateOriginGroup(
  values: OriginGroupValues,
  opened: OriginGroupValues | undefined,
  takenNames: readonly string[],
): OriginGroupErrors {
  const name = values.name.trim();
  const errors: OriginGroupErrors = {};
  if (!name || name.length > MAX_NAME_LENGTH) {
    errors.name = `Enter a name with up to ${MAX_NAME_LENGTH} characters.`;
  } else if (takenNames.includes(name)) {
    errors.name = 'Another origin or origin group of the distribution has this name.';
  }
  if (!values.primaryId) errors.primaryId = 'Choose the primary origin.';
  if (!values.secondaryId) errors.secondaryId = 'Choose the secondary origin.';
  else if (values.secondaryId === values.primaryId) {
    errors.secondaryId = 'Choose another origin than the primary one.';
  }
  if (values.statusCodes.length === 0) errors.statusCodes = 'Choose at least one status code.';
  return errorsOfChanges(errors, values, opened, { secondaryId: ['secondaryId', 'primaryId'] });
}
