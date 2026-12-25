/** Shapes of the shared /api/cognito/user-pools responses; mirrors the API's user-pool-mappers.ts. */

export type UserPoolTier = 'LITE' | 'ESSENTIALS' | 'PLUS';
export type DeletionProtection = 'ACTIVE' | 'INACTIVE';
export type MfaConfiguration = 'OFF' | 'ON' | 'OPTIONAL';

export interface UserPoolSummary {
  id: string;
  name: string;
  creationDate: string | null;
  lastModifiedDate: string | null;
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
  minimum: string | null;
  maximum: string | null;
}

export interface LambdaTrigger {
  /** The LambdaConfig member, for example "PreSignUp" or "PreTokenGenerationConfig". */
  trigger: string;
  lambdaArn: string;
  lambdaVersion: string | null;
}

export type ThreatProtectionMode = 'OFF' | 'AUDIT' | 'ENFORCED';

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
  /** The prefix domain, null without one. */
  domain: string | null;
  customDomain: string | null;
  /** Served by the emulator itself. */
  openIdConfigurationUrl: string;
  tokenSigningKeyUrl: string;
  usernameAttributes: string[];
  aliasAttributes: string[];
  usernameCaseSensitive: boolean | null;
  autoVerifiedAttributes: string[];
  mfaConfiguration: MfaConfiguration;
  passwordPolicy: PasswordPolicy;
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
  attributesRequireVerificationBeforeUpdate: string[];
  allowAdminCreateUserOnly: boolean;
  inviteMessageTemplate: {
    emailMessage: string | null;
    emailSubject: string | null;
    smsMessage: string | null;
  };
  schemaAttributes: SchemaAttribute[];
  lambdaTriggers: LambdaTrigger[];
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
