import type {
  EmailConfigurationType,
  LambdaConfigType,
  SchemaAttributeType,
  SmsConfigurationType,
  UserPoolDescriptionType,
  UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';

export type UserPoolTier = 'LITE' | 'ESSENTIALS' | 'PLUS';
export type DeletionProtection = 'ACTIVE' | 'INACTIVE';
export type MfaConfiguration = 'OFF' | 'ON' | 'OPTIONAL';
export type ThreatProtectionMode = 'OFF' | 'AUDIT' | 'ENFORCED';

// Defaults the emulator and AWS apply when a pool has no value of its own
const DEFAULT_TIER: UserPoolTier = 'ESSENTIALS';
const DEFAULT_MIN_PASSWORD_LENGTH = 8;
const DEFAULT_TEMPORARY_PASSWORD_DAYS = 7;
const WELL_KNOWN_PATH = '.well-known';

export interface UserPoolSummary {
  id: string;
  name: string;
  creationDate: string | null;
  lastModifiedDate: string | null;
  /** Regions the pool is replicated to; the emulator answers ['us-east-1']. */
  replicaRegions: string[];
}

export interface PasswordPolicy {
  minimumLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumbers: boolean;
  requireSymbols: boolean;
  temporaryPasswordValidityDays: number;
  /** How many previous passwords cannot be reused; null when reuse is allowed. */
  passwordHistorySize: number | null;
}

export interface SchemaAttribute {
  /** Custom attributes keep their "custom:" prefix. */
  name: string;
  dataType: 'String' | 'Number' | 'DateTime' | 'Boolean';
  required: boolean;
  mutable: boolean;
  developerOnly: boolean;
  /** Min/max length for strings, min/max value for numbers; null when not set. */
  minimum: string | null;
  maximum: string | null;
}

export interface LambdaTrigger {
  /** The LambdaConfig member, for example "PreSignUp" or "PreTokenGenerationConfig". */
  trigger: string;
  lambdaArn: string;
  /** "V1_0", "V2_0", "V3_0" for the triggers that have versions, otherwise null. */
  lambdaVersion: string | null;
}

/** Amazon SNS, or AWS End User Messaging SMS. */
export type SmsSendingService = 'SNS' | 'EUMS_SMS';

export interface SmsConfiguration {
  sendingService: SmsSendingService;
  roleArn: string;
  externalId: string | null;
  /** Of Amazon SNS only. */
  snsRegion: string | null;
  // Of AWS End User Messaging SMS only
  originationIdentity: string | null;
  configurationSet: string | null;
  indiaEntityId: string | null;
  indiaTemplateId: string | null;
}

/** What sends the emails of a pool. The identity, FROM and configuration set are of Amazon SES. */
export interface EmailSender {
  sendingAccount: 'COGNITO_DEFAULT' | 'DEVELOPER';
  sourceArn: string | null;
  from: string | null;
  configurationSet: string | null;
}

export interface UserPoolDetail {
  id: string;
  name: string;
  arn: string;
  creationDate: string | null;
  lastModifiedDate: string | null;
  estimatedNumberOfUsers: number;
  tier: UserPoolTier;
  deletionProtection: DeletionProtection;
  /** The prefix domain ("my-app"), null without one. */
  domain: string | null;
  customDomain: string | null;
  /** Served by the emulator itself, not by cognito-idp.<region>.amazonaws.com. */
  openIdConfigurationUrl: string;
  tokenSigningKeyUrl: string;
  /** Sign-in identifiers when they replace the user name: "email", "phone_number". */
  usernameAttributes: string[];
  /** Extra sign-in identifiers next to the user name: "email", "phone_number", "preferred_username". */
  aliasAttributes: string[];
  usernameCaseSensitive: boolean | null;
  autoVerifiedAttributes: string[];
  mfaConfiguration: MfaConfiguration;
  passwordPolicy: PasswordPolicy;
  /** Choice-based sign-in factors: "PASSWORD", "EMAIL_OTP", "SMS_OTP", "WEB_AUTHN". */
  allowedFirstAuthFactors: string[];
  /** Null means "Don't remember". */
  deviceConfiguration: {
    challengeRequiredOnNewDevice: boolean;
    deviceOnlyRememberedOnUserPrompt: boolean;
  } | null;
  /** Set apart for the standard sign-in flows and for custom authentication with Lambda. */
  threatProtection: {
    standardAuthMode: ThreatProtectionMode;
    customAuthMode: ThreatProtectionMode;
  };
  accountRecovery: { name: string; priority: number }[];
  emailConfiguration: EmailSender & { replyToEmailAddress: string | null };
  smsConfiguration: SmsConfiguration | null;
  verificationMessageTemplate: {
    defaultEmailOption: 'CONFIRM_WITH_CODE' | 'CONFIRM_WITH_LINK';
    emailMessage: string | null;
    emailSubject: string | null;
    emailMessageByLink: string | null;
    emailSubjectByLink: string | null;
    smsMessage: string | null;
  };
  smsAuthenticationMessage: string | null;
  /** "Keep original attribute value active when an update is pending" is on when not empty. */
  attributesRequireVerificationBeforeUpdate: string[];
  allowAdminCreateUserOnly: boolean;
  inviteMessageTemplate: {
    emailMessage: string | null;
    emailSubject: string | null;
    smsMessage: string | null;
  };
  schemaAttributes: SchemaAttribute[];
  lambdaTriggers: LambdaTrigger[];
  /** KMS key the custom sender triggers decrypt codes with. */
  lambdaKmsKeyId: string | null;
  issuerType: 'ORIGINAL' | 'UPDATED';
  keyConfiguration: {
    keyType: 'AWS_OWNED_KEY' | 'CUSTOMER_MANAGED_KEY';
    kmsKeyArn: string | null;
  };
  /** ACR level ("1" to "4") to its custom value; empty when the pool uses the defaults. */
  acrConfiguration: Record<string, string>;
  tags: Record<string, string>;
}

function isoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toUserPoolSummary(pool: UserPoolDescriptionType): UserPoolSummary {
  return {
    id: pool.Id ?? '',
    name: pool.Name ?? '',
    creationDate: isoDate(pool.CreationDate),
    lastModifiedDate: isoDate(pool.LastModifiedDate),
    replicaRegions: pool.ReplicaRegions ?? [],
  };
}

/** Where Cognito keeps the providers that a federated user is linked to. */
const LINKED_IDENTITIES = 'identities';

/**
 * The attributes of the pool's users. Cognito also lists the one for linked identities, which
 * nobody can edit, map or give an app client access to.
 */
export function toUserAttributes(
  schemaAttributes: SchemaAttributeType[] | undefined,
): SchemaAttributeType[] {
  return (schemaAttributes ?? []).filter(({ Name }) => Name !== LINKED_IDENTITIES);
}

function toSchemaAttribute(attribute: SchemaAttributeType): SchemaAttribute {
  const isNumber = attribute.AttributeDataType === 'Number';
  const constraints = isNumber
    ? {
        minimum: attribute.NumberAttributeConstraints?.MinValue,
        maximum: attribute.NumberAttributeConstraints?.MaxValue,
      }
    : {
        minimum: attribute.StringAttributeConstraints?.MinLength,
        maximum: attribute.StringAttributeConstraints?.MaxLength,
      };
  return {
    name: attribute.Name ?? '',
    dataType: (attribute.AttributeDataType ?? 'String') as SchemaAttribute['dataType'],
    required: attribute.Required ?? false,
    mutable: attribute.Mutable ?? true,
    developerOnly: attribute.DeveloperOnlyAttribute ?? false,
    minimum: constraints.minimum ?? null,
    maximum: constraints.maximum ?? null,
  };
}

/** The service that sends the pool's SMS messages, null for a pool that sends none. */
export function smsSendingServiceOf(
  sms: SmsConfigurationType | undefined,
): SmsSendingService | null {
  if (sms?.EumsSms) return 'EUMS_SMS';
  return sms?.SnsCallerArn ? 'SNS' : null;
}

export function toEmailSender(email: EmailConfigurationType | undefined): EmailSender {
  return {
    sendingAccount: email?.EmailSendingAccount ?? 'COGNITO_DEFAULT',
    sourceArn: email?.SourceArn ?? null,
    from: email?.From ?? null,
    configurationSet: email?.ConfigurationSet ?? null,
  };
}

export function toSmsConfigurationDetail(
  sms: SmsConfigurationType | undefined,
): SmsConfiguration | null {
  const sendingService = smsSendingServiceOf(sms);
  if (!sms || !sendingService) return null;
  const eums = sms.EumsSms;
  return {
    sendingService,
    roleArn: eums?.CallerArn ?? sms.SnsCallerArn ?? '',
    externalId: (eums ? eums.ExternalId : sms.ExternalId) ?? null,
    snsRegion: (eums ? undefined : sms.SnsRegion) ?? null,
    originationIdentity: eums?.OriginationIdentity ?? null,
    configurationSet: eums?.ConfigurationSetName ?? null,
    indiaEntityId: eums?.InEntityId ?? null,
    indiaTemplateId: eums?.InTemplateId ?? null,
  };
}

/** Flattens LambdaConfig into one row per trigger, as the Extensions table lists them. */
export function toLambdaTriggers(config: LambdaConfigType | undefined): LambdaTrigger[] {
  if (!config) return [];
  const triggers: LambdaTrigger[] = [];
  for (const [trigger, value] of Object.entries(config)) {
    if (trigger === 'KMSKeyID' || value === undefined || value === null) continue;
    if (typeof value === 'string') {
      triggers.push({ trigger, lambdaArn: value, lambdaVersion: null });
    } else if (typeof value === 'object' && 'LambdaArn' in value) {
      const versioned = value as { LambdaArn?: string; LambdaVersion?: string };
      triggers.push({
        trigger,
        lambdaArn: versioned.LambdaArn ?? '',
        lambdaVersion: versioned.LambdaVersion ?? null,
      });
    }
  }
  // PreTokenGeneration mirrors PreTokenGenerationConfig, so the versioned row is enough
  const hasVersionedTokenTrigger = triggers.some(
    (row) => row.trigger === 'PreTokenGenerationConfig',
  );
  return hasVersionedTokenTrigger
    ? triggers.filter((row) => row.trigger !== 'PreTokenGeneration')
    : triggers;
}

/** "Level1" to "Level4", as AWS keys them, or "1" to "4", as Playground saved them before. */
const ACR_LEVEL_KEY_PATTERN = /^(?:Level)?([1-4])$/;
const DEFAULT_ACR_VALUE_PREFIX = 'urn:cognito:loa:';

/**
 * The custom ACR names only, keyed by level number. Since release 1.0.1111 the emulator reports
 * every level, the default names included, so those are left out: the pages show the defaults.
 */
function toAcrConfiguration(pool: UserPoolType): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, config] of Object.entries(pool.AcrConfiguration ?? {})) {
    const level = ACR_LEVEL_KEY_PATTERN.exec(key)?.[1];
    const value = config?.AcrValue;
    if (!level || !value || value === `${DEFAULT_ACR_VALUE_PREFIX}${level}`) continue;
    result[level] = value;
  }
  return result;
}

export function toUserPoolDetail(pool: UserPoolType, emulatorEndpoint: string): UserPoolDetail {
  const id = pool.Id ?? '';
  const wellKnownBase = `${emulatorEndpoint.replace(/\/$/, '')}/${id}/${WELL_KNOWN_PATH}`;
  const passwordPolicy = pool.Policies?.PasswordPolicy;
  const email = pool.EmailConfiguration;
  const verification = pool.VerificationMessageTemplate;
  const invite = pool.AdminCreateUserConfig?.InviteMessageTemplate;
  const device = pool.DeviceConfiguration;
  return {
    id,
    name: pool.Name ?? '',
    arn: pool.Arn ?? '',
    creationDate: isoDate(pool.CreationDate),
    lastModifiedDate: isoDate(pool.LastModifiedDate),
    estimatedNumberOfUsers: pool.EstimatedNumberOfUsers ?? 0,
    tier: (pool.UserPoolTier ?? DEFAULT_TIER) as UserPoolTier,
    deletionProtection: (pool.DeletionProtection ?? 'INACTIVE') as DeletionProtection,
    domain: pool.Domain ?? null,
    customDomain: pool.CustomDomain ?? null,
    openIdConfigurationUrl: `${wellKnownBase}/openid-configuration`,
    tokenSigningKeyUrl: `${wellKnownBase}/jwks.json`,
    usernameAttributes: pool.UsernameAttributes ?? [],
    aliasAttributes: pool.AliasAttributes ?? [],
    usernameCaseSensitive: pool.UsernameConfiguration?.CaseSensitive ?? null,
    autoVerifiedAttributes: pool.AutoVerifiedAttributes ?? [],
    mfaConfiguration: (pool.MfaConfiguration ?? 'OFF') as MfaConfiguration,
    passwordPolicy: {
      minimumLength: passwordPolicy?.MinimumLength ?? DEFAULT_MIN_PASSWORD_LENGTH,
      requireUppercase: passwordPolicy?.RequireUppercase ?? false,
      requireLowercase: passwordPolicy?.RequireLowercase ?? false,
      requireNumbers: passwordPolicy?.RequireNumbers ?? false,
      requireSymbols: passwordPolicy?.RequireSymbols ?? false,
      temporaryPasswordValidityDays:
        passwordPolicy?.TemporaryPasswordValidityDays ?? DEFAULT_TEMPORARY_PASSWORD_DAYS,
      passwordHistorySize: passwordPolicy?.PasswordHistorySize ?? null,
    },
    allowedFirstAuthFactors: pool.Policies?.SignInPolicy?.AllowedFirstAuthFactors ?? ['PASSWORD'],
    deviceConfiguration: device
      ? {
          challengeRequiredOnNewDevice: device.ChallengeRequiredOnNewDevice ?? false,
          deviceOnlyRememberedOnUserPrompt: device.DeviceOnlyRememberedOnUserPrompt ?? false,
        }
      : null,
    threatProtection: {
      standardAuthMode: pool.UserPoolAddOns?.AdvancedSecurityMode ?? 'OFF',
      customAuthMode: pool.UserPoolAddOns?.AdvancedSecurityAdditionalFlows?.CustomAuthMode ?? 'OFF',
    },
    accountRecovery: (pool.AccountRecoverySetting?.RecoveryMechanisms ?? [])
      .map((mechanism) => ({ name: mechanism.Name ?? '', priority: mechanism.Priority ?? 0 }))
      .sort((first, second) => first.priority - second.priority),
    emailConfiguration: {
      ...toEmailSender(email),
      replyToEmailAddress: email?.ReplyToEmailAddress ?? null,
    },
    smsConfiguration: toSmsConfigurationDetail(pool.SmsConfiguration),
    verificationMessageTemplate: {
      defaultEmailOption: (verification?.DefaultEmailOption ?? 'CONFIRM_WITH_CODE') as
        'CONFIRM_WITH_CODE' | 'CONFIRM_WITH_LINK',
      emailMessage: verification?.EmailMessage ?? null,
      emailSubject: verification?.EmailSubject ?? null,
      emailMessageByLink: verification?.EmailMessageByLink ?? null,
      emailSubjectByLink: verification?.EmailSubjectByLink ?? null,
      smsMessage: verification?.SmsMessage ?? null,
    },
    smsAuthenticationMessage: pool.SmsAuthenticationMessage ?? null,
    attributesRequireVerificationBeforeUpdate:
      pool.UserAttributeUpdateSettings?.AttributesRequireVerificationBeforeUpdate ?? [],
    allowAdminCreateUserOnly: pool.AdminCreateUserConfig?.AllowAdminCreateUserOnly ?? false,
    inviteMessageTemplate: {
      emailMessage: invite?.EmailMessage ?? null,
      emailSubject: invite?.EmailSubject ?? null,
      smsMessage: invite?.SMSMessage ?? null,
    },
    schemaAttributes: toUserAttributes(pool.SchemaAttributes).map(toSchemaAttribute),
    lambdaTriggers: toLambdaTriggers(pool.LambdaConfig),
    lambdaKmsKeyId: pool.LambdaConfig?.KMSKeyID ?? null,
    issuerType: (pool.IssuerConfiguration?.Type ?? 'ORIGINAL') as 'ORIGINAL' | 'UPDATED',
    keyConfiguration: {
      keyType: (pool.KeyConfiguration?.KeyType ?? 'AWS_OWNED_KEY') as
        'AWS_OWNED_KEY' | 'CUSTOMER_MANAGED_KEY',
      kmsKeyArn: pool.KeyConfiguration?.KmsKeyArn ?? null,
    },
    acrConfiguration: toAcrConfiguration(pool),
    tags: pool.UserPoolTags ?? {},
  };
}
