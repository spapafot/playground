import type { UserPoolDetail, UserPoolSummary } from './cognito-types';

export const TEST_POOL_ID = 'us-east-1_TestPool1';
const ACCOUNT_ID = '000000000000';
const CREATED_AT = '2026-11-20T10:00:00.000Z';
const EMULATOR_ENDPOINT = 'https://127.0.0.1:9297';

/** URLs the web calls, with the /api prefix the fetch stub sees. */
export const cognitoApiUrls = {
  userPools: '/api/cognito/user-pools',
  userPool: (poolId: string = TEST_POOL_ID) =>
    `/api/cognito/user-pools/${encodeURIComponent(poolId)}`,
};

export function createUserPoolSummary(overrides: Partial<UserPoolSummary> = {}): UserPoolSummary {
  return {
    id: TEST_POOL_ID,
    name: 'lc-cog-test-pool',
    creationDate: CREATED_AT,
    lastModifiedDate: CREATED_AT,
    replicaRegions: ['us-east-1'],
    ...overrides,
  };
}

/** A pool as the emulator creates it: email sign-in, Essentials, defaults everywhere else. */
export function createUserPoolDetail(overrides: Partial<UserPoolDetail> = {}): UserPoolDetail {
  const id = overrides.id ?? TEST_POOL_ID;
  return {
    id,
    name: 'lc-cog-test-pool',
    arn: `arn:aws:cognito-idp:us-east-1:${ACCOUNT_ID}:userpool/${id}`,
    creationDate: CREATED_AT,
    lastModifiedDate: CREATED_AT,
    estimatedNumberOfUsers: 0,
    tier: 'ESSENTIALS',
    deletionProtection: 'INACTIVE',
    domain: null,
    customDomain: null,
    openIdConfigurationUrl: `${EMULATOR_ENDPOINT}/${id}/.well-known/openid-configuration`,
    tokenSigningKeyUrl: `${EMULATOR_ENDPOINT}/${id}/.well-known/jwks.json`,
    usernameAttributes: ['email'],
    aliasAttributes: [],
    usernameCaseSensitive: false,
    autoVerifiedAttributes: ['email'],
    mfaConfiguration: 'OFF',
    passwordPolicy: {
      minimumLength: 8,
      requireUppercase: true,
      requireLowercase: true,
      requireNumbers: true,
      requireSymbols: true,
      temporaryPasswordValidityDays: 7,
      passwordHistorySize: null,
    },
    allowedFirstAuthFactors: ['PASSWORD'],
    deviceConfiguration: null,
    threatProtection: { standardAuthMode: 'OFF', customAuthMode: 'OFF' },
    accountRecovery: [
      { name: 'verified_email', priority: 1 },
      { name: 'verified_phone_number', priority: 2 },
    ],
    emailConfiguration: {
      sendingAccount: 'COGNITO_DEFAULT',
      sourceArn: null,
      from: null,
      replyToEmailAddress: null,
      configurationSet: null,
    },
    smsConfiguration: null,
    verificationMessageTemplate: {
      defaultEmailOption: 'CONFIRM_WITH_CODE',
      emailMessage: null,
      emailSubject: null,
      emailMessageByLink: null,
      emailSubjectByLink: null,
      smsMessage: null,
    },
    smsAuthenticationMessage: null,
    attributesRequireVerificationBeforeUpdate: [],
    allowAdminCreateUserOnly: false,
    inviteMessageTemplate: { emailMessage: null, emailSubject: null, smsMessage: null },
    schemaAttributes: [
      {
        name: 'sub',
        dataType: 'String',
        required: true,
        mutable: false,
        developerOnly: false,
        minimum: '1',
        maximum: '2048',
      },
      {
        name: 'email',
        dataType: 'String',
        required: true,
        mutable: true,
        developerOnly: false,
        minimum: '0',
        maximum: '2048',
      },
    ],
    lambdaTriggers: [],
    lambdaKmsKeyId: null,
    issuerType: 'ORIGINAL',
    keyConfiguration: { keyType: 'AWS_OWNED_KEY', kmsKeyArn: null },
    acrConfiguration: {},
    tags: {},
    ...overrides,
  };
}
