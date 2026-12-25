import {
  type CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  type EumsSmsConfigurationType,
  type SmsConfigurationType,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  type IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { type OnFailure, withRollback } from '../../shared/with-rollback.js';
import type { CognitoContext } from '../cognito-context.js';
import { given } from '../given.js';
import {
  type SmsSendingService,
  smsSendingServiceOf,
  toSmsConfigurationDetail,
} from '../user-pool-mappers.js';
import { updateUserPool } from '../user-pool-update.js';
import { CognitoSettingsRequestError } from './authentication-errors.js';

const COGNITO_SERVICE_PRINCIPAL = 'cognito-idp.amazonaws.com';

/** What a new role is for, and the one permission it needs. */
const ROLE_OF_SERVICE: Record<
  SmsSendingService,
  { description: string; policyName: string; action: string }
> = {
  SNS: {
    description: 'Allows Amazon Cognito to send SMS messages with Amazon SNS.',
    policyName: 'CognitoSnsPublish',
    action: 'sns:Publish',
  },
  EUMS_SMS: {
    description: 'Allows Amazon Cognito to send SMS messages with AWS End User Messaging SMS.',
    policyName: 'CognitoSendTextMessage',
    action: 'sms-voice:SendTextMessage',
  },
};

/** A setting that is left out stays as it is; null clears one. */
export interface SmsSettings {
  sendingService?: SmsSendingService;
  role?: { type: 'existing'; arn: string } | { type: 'new'; name: string };
  externalId?: string;
  /** For Amazon SNS only. */
  snsRegion?: string;
  // For AWS End User Messaging SMS only
  originationIdentity?: string | null;
  configurationSet?: string | null;
  /** India's Distributed Ledger Technology rules ask for both. */
  indiaEntityId?: string | null;
  indiaTemplateId?: string | null;
}

/** The trust the emulator checks before it accepts an SMS role (otherwise InvalidSmsRoleTrustRelationshipException). */
export function smsRoleTrustPolicy(externalId: string): string {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { Service: COGNITO_SERVICE_PRINCIPAL },
        Action: 'sts:AssumeRole',
        Condition: { StringEquals: { 'sts:ExternalId': externalId } },
      },
    ],
  });
}

async function createSmsRole(
  iam: IAMClient,
  roleName: string,
  externalId: string,
  service: SmsSendingService,
  onFailure: OnFailure,
): Promise<string> {
  const { description, policyName, action } = ROLE_OF_SERVICE[service];
  const { Role } = await iam.send(
    new CreateRoleCommand({
      RoleName: roleName,
      AssumeRolePolicyDocument: smsRoleTrustPolicy(externalId),
      Description: description,
    }),
  );
  onFailure(() => iam.send(new DeleteRoleCommand({ RoleName: roleName })));
  if (!Role?.Arn) throw new Error(`CreateRole returned no ARN for ${roleName}.`);
  await iam.send(
    new PutRolePolicyCommand({
      RoleName: roleName,
      PolicyName: policyName,
      PolicyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Action: action, Resource: '*' }],
      }),
    }),
  );
  onFailure(() =>
    iam.send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: policyName })),
  );
  return Role.Arn;
}

async function currentSmsConfiguration(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<SmsConfigurationType | undefined> {
  const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  return UserPool?.SmsConfiguration;
}

/** The external ID of the current role, whichever service it is for. */
function externalIdOf(current: SmsConfigurationType | undefined): string | undefined {
  return current?.EumsSms ? current.EumsSms.ExternalId : current?.ExternalId;
}

/** Takes the settings that the request gives; null clears one. */
function withOptional<Settings extends object>(
  current: Settings,
  changes: { [Member in keyof Settings]?: Settings[Member] | null },
): Settings {
  const cleared = Object.fromEntries(
    Object.entries(given(changes)).map(([member, value]) => [member, value ?? undefined]),
  );
  return { ...current, ...cleared };
}

/**
 * The current configuration with only the given settings changed. A pool sends its messages with
 * one of the two services, so a switch drops the settings of the other one, except for the role
 * and its external ID.
 */
export function toSmsConfiguration(
  settings: Omit<SmsSettings, 'role'> & { roleArn?: string },
  current: SmsConfigurationType = {},
): SmsConfigurationType {
  const currentService = smsSendingServiceOf(current);
  const service = settings.sendingService ?? currentService ?? 'SNS';
  const isSwitch = service !== currentService;
  const roleArn = settings.roleArn ?? current.EumsSms?.CallerArn ?? current.SnsCallerArn;
  const externalId = settings.externalId ?? externalIdOf(current);
  if (!roleArn) {
    throw new CognitoSettingsRequestError(
      'InvalidParameterException',
      'An SMS configuration needs an IAM role.',
    );
  }
  if (service === 'SNS') {
    return {
      ...(isSwitch ? {} : current),
      SnsCallerArn: roleArn,
      ...given({ ExternalId: externalId, SnsRegion: settings.snsRegion }),
    };
  }
  const eumsSms: EumsSmsConfigurationType = {
    ...current.EumsSms,
    CallerArn: roleArn,
    ...given({ ExternalId: externalId }),
  };
  return {
    ...(isSwitch ? {} : current),
    EumsSms: withOptional(eumsSms, {
      OriginationIdentity: settings.originationIdentity,
      ConfigurationSetName: settings.configurationSet,
      InEntityId: settings.indiaEntityId,
      InTemplateId: settings.indiaTemplateId,
    }),
  };
}

/**
 * `loaded` is the configuration that the form was opened with, null for none. Its parts belong
 * together: the role trusts one external ID and may send with one service only.
 */
export async function setSmsConfiguration(
  context: CognitoContext,
  userPoolId: string,
  { role, ...settings }: SmsSettings,
  loaded?: Record<string, unknown> | null,
): Promise<void> {
  function assertLoadedSms(current: SmsConfigurationType | undefined): void {
    assertLoadedState('The SMS configuration', loaded, toSmsConfigurationDetail(current));
  }

  // A role created for a save that fails would only clutter IAM
  await withRollback(async (onFailure) => {
    let roleArn = role?.type === 'existing' ? role.arn : undefined;
    if (role?.type === 'new') {
      const current = await currentSmsConfiguration(context.cognito(), userPoolId);
      assertLoadedSms(current);
      const externalId = settings.externalId ?? externalIdOf(current);
      if (externalId === undefined) {
        throw new CognitoSettingsRequestError(
          'InvalidParameterException',
          'A new IAM role needs an external ID.',
        );
      }
      const service = settings.sendingService ?? smsSendingServiceOf(current) ?? 'SNS';
      roleArn = await createSmsRole(context.iam(), role.name, externalId, service, onFailure);
    }
    await updateUserPool(context.cognito(), userPoolId, ({ SmsConfiguration }) => {
      assertLoadedSms(SmsConfiguration);
      return { SmsConfiguration: toSmsConfiguration({ ...settings, roleArn }, SmsConfiguration) };
    });
  });
}
