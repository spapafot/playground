import {
  type CognitoIdentityProviderClient,
  type EmailConfigurationType,
  GetUserPoolMfaConfigCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  type IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import type { CognitoContext } from '../cognito-context.js';
import { updateMfaConfig, updateUserPool } from '../user-pool-update.js';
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

export type EmailSettings =
  | { sendingAccount: 'COGNITO_DEFAULT'; replyToEmailAddress: string | null }
  | {
      sendingAccount: 'DEVELOPER';
      fromEmailAddress: string;
      fromSenderName: string | null;
      replyToEmailAddress: string | null;
      configurationSet: string | null;
    };

export interface SmsSettings {
  role: { type: 'existing'; arn: string } | { type: 'new'; name: string };
  externalId: string;
  snsRegion: string;
}

export interface PasswordPolicySettings {
  minimumLength: number;
  requireNumbers: boolean;
  requireSymbols: boolean;
  requireUppercase: boolean;
  requireLowercase: boolean;
  temporaryPasswordValidityDays: number;
  /** Null allows the reuse of previous passwords. */
  passwordHistorySize: number | null;
}

export interface PasskeySettings {
  userVerification: UserVerification;
  relyingPartyId: string;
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

export function toEmailConfiguration(settings: EmailSettings): EmailConfigurationType {
  const replyTo = settings.replyToEmailAddress ?? undefined;
  if (settings.sendingAccount === 'COGNITO_DEFAULT') {
    return { EmailSendingAccount: 'COGNITO_DEFAULT', ReplyToEmailAddress: replyTo };
  }
  const address = settings.fromEmailAddress;
  return {
    EmailSendingAccount: 'DEVELOPER',
    SourceArn: sesIdentityArn(address),
    // EmailConfiguration.From takes "Sender name <address>" or the address alone
    From: settings.fromSenderName ? `${settings.fromSenderName} <${address}>` : address,
    ReplyToEmailAddress: replyTo,
    ConfigurationSet: settings.configurationSet ?? undefined,
  };
}

export async function setEmailConfiguration(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: EmailSettings,
): Promise<void> {
  await updateUserPool(client, userPoolId, { EmailConfiguration: toEmailConfiguration(settings) });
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
): Promise<string> {
  const { Role } = await iam.send(
    new CreateRoleCommand({
      RoleName: roleName,
      AssumeRolePolicyDocument: smsRoleTrustPolicy(externalId),
      Description: SMS_ROLE_DESCRIPTION,
    }),
  );
  if (!Role?.Arn) throw new Error(`CreateRole returned no ARN for ${roleName}.`);
  await iam.send(
    new PutRolePolicyCommand({
      RoleName: roleName,
      PolicyName: SMS_ROLE_POLICY_NAME,
      PolicyDocument: SMS_ROLE_POLICY,
    }),
  );
  return Role.Arn;
}

async function deleteSmsRole(iam: IAMClient, roleName: string): Promise<void> {
  await iam.send(
    new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: SMS_ROLE_POLICY_NAME }),
  );
  await iam.send(new DeleteRoleCommand({ RoleName: roleName }));
}

export async function setSmsConfiguration(
  context: CognitoContext,
  userPoolId: string,
  settings: SmsSettings,
): Promise<void> {
  const { role } = settings;
  const roleArn =
    role.type === 'existing'
      ? role.arn
      : await createSmsRole(context.iam(), role.name, settings.externalId);
  try {
    await updateUserPool(context.cognito(), userPoolId, {
      SmsConfiguration: {
        SnsCallerArn: roleArn,
        ExternalId: settings.externalId,
        SnsRegion: settings.snsRegion,
      },
    });
  } catch (error) {
    // A role created for a save that failed would only clutter IAM; the save's error matters
    if (role.type === 'new') await deleteSmsRole(context.iam(), role.name).catch(() => undefined);
    throw error;
  }
}

export async function setPasswordPolicy(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: PasswordPolicySettings,
): Promise<void> {
  await updateUserPool(client, userPoolId, {
    Policies: {
      PasswordPolicy: {
        MinimumLength: settings.minimumLength,
        RequireNumbers: settings.requireNumbers,
        RequireSymbols: settings.requireSymbols,
        RequireUppercase: settings.requireUppercase,
        RequireLowercase: settings.requireLowercase,
        TemporaryPasswordValidityDays: settings.temporaryPasswordValidityDays,
        PasswordHistorySize: settings.passwordHistorySize ?? undefined,
      },
    },
  });
}

export async function setPasskeyConfiguration(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: PasskeySettings,
): Promise<void> {
  await updateMfaConfig(client, userPoolId, {
    WebAuthnConfiguration: {
      RelyingPartyId: settings.relyingPartyId,
      UserVerification: settings.userVerification,
    },
  });
}
