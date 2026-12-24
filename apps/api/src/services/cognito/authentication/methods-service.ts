import {
  type CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  type EmailConfigurationType,
  GetUserPoolMfaConfigCommand,
  type SmsConfigurationType,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  type IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { withRollback, type OnFailure } from '../../shared/with-rollback.js';
import type { CognitoContext } from '../cognito-context.js';
import { given } from '../given.js';
import { updateMfaConfig, updateUserPool } from '../user-pool-update.js';
import { CognitoSettingsRequestError } from './authentication-errors.js';
import {
  type MfaConfigDetail,
  toMfaConfigDetail,
  type UserVerification,
} from './mfa-config-mappers.js';

/**
 * Playground has no SES pages to pick a verified identity from, so the FROM address becomes an
 * identity ARN in the emulator's only Region and account.
 */
const SES_IDENTITY_ARN_PREFIX = 'arn:aws:ses:us-east-1:000000000000:identity/';
const COGNITO_SERVICE_PRINCIPAL = 'cognito-idp.amazonaws.com';
export const SMS_ROLE_POLICY_NAME = 'CognitoSnsPublish';
const SMS_ROLE_DESCRIPTION = 'Allows Amazon Cognito to send SMS messages with Amazon SNS.';

/** A setting that is left out stays as it is; null clears one. */
export interface EmailSettings {
  sendingAccount?: 'COGNITO_DEFAULT' | 'DEVELOPER';
  fromEmailAddress?: string;
  fromSenderName?: string | null;
  replyToEmailAddress?: string | null;
  configurationSet?: string | null;
}

/** A setting that is left out stays as it is. */
export interface SmsSettings {
  role?: { type: 'existing'; arn: string } | { type: 'new'; name: string };
  externalId?: string;
  snsRegion?: string;
}

/** A setting that is left out stays as it is. */
export interface PasswordPolicySettings {
  minimumLength?: number;
  requireNumbers?: boolean;
  requireSymbols?: boolean;
  requireUppercase?: boolean;
  requireLowercase?: boolean;
  temporaryPasswordValidityDays?: number;
  /** Null allows the reuse of previous passwords. */
  passwordHistorySize?: number | null;
}

/** A setting that is left out stays as it is. */
export interface PasskeySettings {
  userVerification?: UserVerification;
  relyingPartyId?: string;
}

export async function getMfaConfig(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<MfaConfigDetail> {
  return toMfaConfigDetail(
    await client.send(new GetUserPoolMfaConfigCommand({ UserPoolId: userPoolId })),
  );
}

export function sesIdentityArn(emailAddress: string): string {
  return `${SES_IDENTITY_ARN_PREFIX}${emailAddress}`;
}

/** EmailConfiguration.From holds "Sender name <address>" or the address alone. */
function parseFrom(from: string | undefined): { address?: string; senderName?: string } {
  const [, senderName, address] = from?.match(/^(.*)<([^>]+)>\s*$/) ?? [];
  if (address) return { address: address.trim(), senderName: senderName?.trim() || undefined };
  return { address: from?.trim() || undefined };
}

/** The address or the domain of an SES identity. */
function identityOf(identityArn: string | undefined): string | undefined {
  return identityArn?.split(':identity/')[1]?.toLowerCase();
}

/** A verified domain covers its addresses and those of its subdomains. */
function coversAddress(identityArn: string | undefined, address: string): boolean {
  const identity = identityOf(identityArn);
  if (!identity) return false;
  const [, domain = ''] = address.toLowerCase().split('@');
  return (
    identity === address.toLowerCase() || identity === domain || domain.endsWith(`.${identity}`)
  );
}

/** The current configuration with only the given settings changed. */
export function toEmailConfiguration(
  settings: EmailSettings,
  current: EmailConfigurationType = {},
): EmailConfigurationType {
  const sendingAccount = settings.sendingAccount ?? current.EmailSendingAccount;
  const isSwitchToCognito =
    settings.sendingAccount === 'COGNITO_DEFAULT' && current.EmailSendingAccount === 'DEVELOPER';
  const configuration: EmailConfigurationType = {
    // The identity, the sender and the configuration set belong to Amazon SES
    ...(isSwitchToCognito ? { ReplyToEmailAddress: current.ReplyToEmailAddress } : current),
    EmailSendingAccount: sendingAccount,
  };
  if (settings.replyToEmailAddress !== undefined) {
    configuration.ReplyToEmailAddress = settings.replyToEmailAddress ?? undefined;
  }
  if (sendingAccount !== 'DEVELOPER') return configuration;

  if (settings.configurationSet !== undefined) {
    configuration.ConfigurationSet = settings.configurationSet ?? undefined;
  }
  if (settings.fromEmailAddress !== undefined || settings.fromSenderName !== undefined) {
    const stored = parseFrom(current.From);
    // Without a From of its own, the pool sends from the address of its identity
    const address = settings.fromEmailAddress ?? stored.address ?? identityOf(current.SourceArn);
    if (!address?.includes('@')) {
      throw new CognitoSettingsRequestError(
        'InvalidParameterException',
        'A sender name needs a FROM email address.',
      );
    }
    const senderName =
      settings.fromSenderName === undefined ? stored.senderName : settings.fromSenderName;
    configuration.From = senderName ? `${senderName} <${address}>` : address;
    if (!coversAddress(current.SourceArn, address)) {
      configuration.SourceArn = sesIdentityArn(address);
    }
  }
  if (settings.sendingAccount === 'DEVELOPER' && !configuration.SourceArn) {
    throw new CognitoSettingsRequestError(
      'InvalidParameterException',
      'Sending email with Amazon SES needs a FROM email address.',
    );
  }
  return configuration;
}

export async function setEmailConfiguration(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: EmailSettings,
): Promise<void> {
  await updateUserPool(client, userPoolId, ({ EmailConfiguration }) => ({
    EmailConfiguration: toEmailConfiguration(settings, EmailConfiguration),
  }));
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

const SMS_ROLE_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Effect: 'Allow', Action: 'sns:Publish', Resource: '*' }],
});

async function createSmsRole(
  iam: IAMClient,
  roleName: string,
  externalId: string,
  onFailure: OnFailure,
): Promise<string> {
  const { Role } = await iam.send(
    new CreateRoleCommand({
      RoleName: roleName,
      AssumeRolePolicyDocument: smsRoleTrustPolicy(externalId),
      Description: SMS_ROLE_DESCRIPTION,
    }),
  );
  onFailure(() => iam.send(new DeleteRoleCommand({ RoleName: roleName })));
  if (!Role?.Arn) throw new Error(`CreateRole returned no ARN for ${roleName}.`);
  await iam.send(
    new PutRolePolicyCommand({
      RoleName: roleName,
      PolicyName: SMS_ROLE_POLICY_NAME,
      PolicyDocument: SMS_ROLE_POLICY,
    }),
  );
  onFailure(() =>
    iam.send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: SMS_ROLE_POLICY_NAME })),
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

export async function setSmsConfiguration(
  context: CognitoContext,
  userPoolId: string,
  settings: SmsSettings,
): Promise<void> {
  const { role, externalId, snsRegion } = settings;
  // A role created for a save that fails would only clutter IAM
  await withRollback(async (onFailure) => {
    let roleArn = role?.type === 'existing' ? role.arn : undefined;
    if (role?.type === 'new') {
      const trustedExternalId =
        externalId ?? (await currentSmsConfiguration(context.cognito(), userPoolId))?.ExternalId;
      if (trustedExternalId === undefined) {
        throw new CognitoSettingsRequestError(
          'InvalidParameterException',
          'A new IAM role needs an external ID.',
        );
      }
      roleArn = await createSmsRole(context.iam(), role.name, trustedExternalId, onFailure);
    }
    await updateUserPool(context.cognito(), userPoolId, ({ SmsConfiguration }) => {
      const callerArn = roleArn ?? SmsConfiguration?.SnsCallerArn;
      if (!callerArn) {
        throw new CognitoSettingsRequestError(
          'InvalidParameterException',
          'An SMS configuration needs an IAM role.',
        );
      }
      return {
        SmsConfiguration: {
          ...SmsConfiguration,
          SnsCallerArn: callerArn,
          ...given({ ExternalId: externalId, SnsRegion: snsRegion }),
        },
      };
    });
  });
}

export async function setPasswordPolicy(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: PasswordPolicySettings,
): Promise<void> {
  const { passwordHistorySize } = settings;
  await updateUserPool(client, userPoolId, ({ Policies }) => ({
    Policies: {
      PasswordPolicy: {
        ...Policies?.PasswordPolicy,
        ...given({
          MinimumLength: settings.minimumLength,
          RequireNumbers: settings.requireNumbers,
          RequireSymbols: settings.requireSymbols,
          RequireUppercase: settings.requireUppercase,
          RequireLowercase: settings.requireLowercase,
          TemporaryPasswordValidityDays: settings.temporaryPasswordValidityDays,
        }),
        ...(passwordHistorySize === undefined
          ? {}
          : { PasswordHistorySize: passwordHistorySize ?? undefined }),
      },
    },
  }));
}

export async function setPasskeyConfiguration(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: PasskeySettings,
): Promise<void> {
  await updateMfaConfig(client, userPoolId, ({ WebAuthnConfiguration }) => ({
    WebAuthnConfiguration: {
      ...WebAuthnConfiguration,
      ...given({
        RelyingPartyId: settings.relyingPartyId,
        UserVerification: settings.userVerification,
      }),
    },
  }));
}
