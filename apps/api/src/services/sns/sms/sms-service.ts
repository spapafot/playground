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

export interface UpdateSmsPreferencesInput {
  defaultMessageType: SmsType;
  /** Empty values clear the setting. */
  defaultSenderId: string;
  monthlySpendLimit: number;
  deliveryStatusRoleArn: string;
  successSampleRate: number;
  usageReportBucket: string;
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

export async function updateSmsPreferences(
  client: SNSClient,
  input: UpdateSmsPreferencesInput,
): Promise<void> {
  await client.send(
    new SetSMSAttributesCommand({
      attributes: {
        DefaultSMSType: input.defaultMessageType,
        DefaultSenderID: input.defaultSenderId,
        MonthlySpendLimit: String(input.monthlySpendLimit),
        DeliveryStatusIAMRole: input.deliveryStatusRoleArn,
        DeliveryStatusSuccessSamplingRate: String(input.successSampleRate),
        UsageReportS3Bucket: input.usageReportBucket,
      },
    }),
  );
}
