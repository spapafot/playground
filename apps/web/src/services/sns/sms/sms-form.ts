import type { SmsPreferences, SmsType, UpdateSmsPreferencesInput } from './sms-api';

export interface SmsFormValues {
  defaultMessageType: SmsType;
  defaultSenderId: string;
  /** Numbers are kept as typed. */
  monthlySpendLimit: string;
  deliveryStatusRoleArn: string;
  successSampleRate: string;
  usageReportBucket: string;
}

export type SmsFormErrors = Partial<Record<keyof SmsFormValues, string>>;

const WHOLE_NUMBER_PATTERN = /^\d+$/;
const SENDER_ID_PATTERN = /^(?=.*[A-Za-z])[A-Za-z0-9]{1,11}$/;
const ROLE_ARN_PREFIX = 'arn:aws:iam::';
const MAX_PERCENT = 100;
/** The spend limit of an account that never changed it. */
const DEFAULT_SPEND_LIMIT = '1';
const DEFAULT_SAMPLE_RATE = '0';

export const SENDER_ID_CONSTRAINT =
  'Up to 11 letters and numbers, with at least one letter and no spaces.';

export function valuesFromPreferences(preferences: SmsPreferences): SmsFormValues {
  return {
    defaultMessageType:
      preferences.defaultMessageType === 'Transactional' ? 'Transactional' : 'Promotional',
    defaultSenderId: preferences.defaultSenderId ?? '',
    monthlySpendLimit: preferences.monthlySpendLimit ?? DEFAULT_SPEND_LIMIT,
    deliveryStatusRoleArn: preferences.deliveryStatusRoleArn ?? '',
    successSampleRate: preferences.successSampleRate ?? DEFAULT_SAMPLE_RATE,
    usageReportBucket: preferences.usageReportBucket ?? '',
  };
}

export function validateSmsForm(values: SmsFormValues): SmsFormErrors {
  const errors: SmsFormErrors = {};
  const senderId = values.defaultSenderId.trim();
  const sampleRate = values.successSampleRate.trim();
  const roleArn = values.deliveryStatusRoleArn.trim();

  if (senderId !== '' && !SENDER_ID_PATTERN.test(senderId)) {
    errors.defaultSenderId = SENDER_ID_CONSTRAINT;
  }
  if (!WHOLE_NUMBER_PATTERN.test(values.monthlySpendLimit.trim())) {
    errors.monthlySpendLimit = 'Enter a whole number of US dollars.';
  }
  if (!WHOLE_NUMBER_PATTERN.test(sampleRate) || Number(sampleRate) > MAX_PERCENT) {
    errors.successSampleRate = 'Enter a whole number from 0 to 100.';
  }
  if (roleArn !== '' && !roleArn.startsWith(ROLE_ARN_PREFIX)) {
    errors.deliveryStatusRoleArn = 'Enter a role ARN.';
  }
  return errors;
}

export function buildSmsPreferences(values: SmsFormValues): UpdateSmsPreferencesInput {
  return {
    defaultMessageType: values.defaultMessageType,
    defaultSenderId: values.defaultSenderId.trim(),
    monthlySpendLimit: Number(values.monthlySpendLimit.trim()),
    deliveryStatusRoleArn: values.deliveryStatusRoleArn.trim(),
    successSampleRate: Number(values.successSampleRate.trim()),
    usageReportBucket: values.usageReportBucket.trim(),
  };
}
