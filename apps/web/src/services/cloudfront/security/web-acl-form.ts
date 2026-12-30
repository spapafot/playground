import { EMPTY_VALUE } from '../../../config';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { wafKeyFromArn } from '../../waf/waf-paths';
import type { WebAclChoice } from '../cloudfront-types';

export const WEB_ACL_LABEL = 'Protection pack (web ACL)';

export interface WebAclValues {
  isEnabled: boolean;
  /** Whether a web ACL of the user does it instead of a new one. */
  usesExisting: boolean;
  arn: string | null;
  isMonitoring: boolean;
}

export interface WebAclErrors {
  arn?: string;
}

export const NO_WEB_ACL_VALUES: WebAclValues = {
  isEnabled: false,
  usesExisting: false,
  arn: null,
  isMonitoring: false,
};

/** The name in the ARN of a web ACL. A distribution can also store another text. */
export function webAclName(arn: string): string {
  return wafKeyFromArn(arn)?.name ?? arn;
}

export function toWebAclValues(arn: string | null): WebAclValues {
  return arn
    ? { ...NO_WEB_ACL_VALUES, isEnabled: true, usesExisting: true, arn }
    : NO_WEB_ACL_VALUES;
}

export function toStoredChoice(arn: string | null): WebAclChoice {
  return arn ? { kind: 'existing', arn } : { kind: 'none' };
}

export function toWebAclChoice(values: WebAclValues): WebAclChoice {
  const { isEnabled, usesExisting, arn, isMonitoring } = values;
  if (!isEnabled) return { kind: 'none' };
  return usesExisting
    ? { kind: 'existing', arn: arn ?? '' }
    : { kind: 'recommended', isMonitoring };
}

export function validateWebAcl({ isEnabled, usesExisting, arn }: WebAclValues): WebAclErrors {
  return isEnabled && usesExisting && !arn ? { arn: 'Choose a protection pack (web ACL).' } : {};
}

/** They make one choice: after a change elsewhere, none of them can come from another one. */
export function reapplyWebAcl(
  opened: WebAclValues,
  current: WebAclValues,
  reopened: WebAclValues,
): WebAclValues {
  return reapplyFields(opened, current, reopened, [
    ['isEnabled', 'usesExisting', 'arn', 'isMonitoring'],
  ]);
}

/** For the message about a change elsewhere. */
export function describeWebAcl(values: WebAclValues): FieldTexts {
  const { isEnabled, usesExisting, arn } = values;
  const existing = arn ? webAclName(arn) : EMPTY_VALUE;
  return { [WEB_ACL_LABEL]: !isEnabled ? 'None' : usesExisting ? existing : 'A new one' };
}
