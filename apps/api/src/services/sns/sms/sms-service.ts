import {
  GetSMSAttributesCommand,
  GetSMSSandboxAccountStatusCommand,
  SetSMSAttributesCommand,
  type SNSClient,
} from '@aws-sdk/client-sns';

export const SMS_TYPES = ['Promotional', 'Transactional'] as const;

export type SmsType = (typeof SMS_TYPES)[number];

export interface SmsPreferences {
  isInSandbox: boolean;
  /** Null while the account never set it; SNS then sends as Promotional. */
  defaultMessageType: string | null;
  defaultSenderId: string | null;
  /** In US dollars. */
  monthlySpendLimit: string | null;
  /** The role that lets SNS write the delivery status of SMS messages. */
  deliveryStatusRoleArn: string | null;
  successSampleRate: string | null;
  usageReportBucket: string | null;
}

/** Only the preferences that the user changed: SNS keeps the others. */
export interface UpdateSmsPreferencesInput {
  defaultMessageType?: SmsType;
  /** Empty values clear the setting. */
  defaultSenderId?: string;
  monthlySpendLimit?: number;
  deliveryStatusRoleArn?: string;
  successSampleRate?: number;
  usageReportBucket?: string;
}

export async function getSmsPreferences(client: SNSClient): Promise<SmsPreferences> {
  const [preferences, sandbox] = await Promise.all([
    client.send(new GetSMSAttributesCommand({})),
    client.send(new GetSMSSandboxAccountStatusCommand({})),
  ]);
  const attributes = preferences.attributes ?? {};
  return {
    isInSandbox: sandbox.IsInSandbox ?? true,
    defaultMessageType: attributes.DefaultSMSType || null,
    defaultSenderId: attributes.DefaultSenderID || null,
    monthlySpendLimit: attributes.MonthlySpendLimit || null,
    deliveryStatusRoleArn: attributes.DeliveryStatusIAMRole || null,
    successSampleRate: attributes.DeliveryStatusSuccessSamplingRate || null,
    usageReportBucket: attributes.UsageReportS3Bucket || null,
  };
}

const ATTRIBUTE_NAMES: Record<keyof UpdateSmsPreferencesInput, string> = {
  defaultMessageType: 'DefaultSMSType',
  defaultSenderId: 'DefaultSenderID',
  monthlySpendLimit: 'MonthlySpendLimit',
  deliveryStatusRoleArn: 'DeliveryStatusIAMRole',
  successSampleRate: 'DeliveryStatusSuccessSamplingRate',
  usageReportBucket: 'UsageReportS3Bucket',
};

export async function updateSmsPreferences(
  client: SNSClient,
  input: UpdateSmsPreferencesInput,
): Promise<void> {
  const attributes = Object.fromEntries(
    Object.entries(input)
      .filter(([, value]) => value !== undefined)
      .map(([field, value]) => [
        ATTRIBUTE_NAMES[field as keyof UpdateSmsPreferencesInput],
        String(value),
      ]),
  );
  await client.send(new SetSMSAttributesCommand({ attributes }));
}
