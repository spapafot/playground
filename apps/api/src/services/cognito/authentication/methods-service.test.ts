import {
  CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  GetUserPoolMfaConfigCommand,
  SetUserPoolMfaConfigCommand,
  UpdateUserPoolCommand,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CognitoContext } from '../cognito-context.js';
import {
  getMfaConfig,
  setEmailConfiguration,
  setPasskeyConfiguration,
  setPasswordPolicy,
  setSmsConfiguration,
  SMS_ROLE_POLICY_NAME,
  smsRoleTrustPolicy,
  toEmailConfiguration,
} from './methods-service.js';

const POOL_ID = 'us-east-1_abc123';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-cog-auth-sms';
const credentials = { accessKeyId: 'key', secretAccessKey: 'secret' };
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const iamMock = mockClient(IAMClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1', credentials });
const iamClient = new IAMClient({ region: 'us-east-1', credentials });
const context = {
  cognito: () => client,
  iam: () => iamClient,
  emulatorEndpoint: 'https://127.0.0.1:9297',
} as unknown as CognitoContext;

function mockPool(overrides: Partial<UserPoolType> = {}): void {
  cognitoMock.on(DescribeUserPoolCommand).resolves({
    UserPool: {
      Id: POOL_ID,
      Name: 'lc-cog-auth-pool',
      MfaConfiguration: 'OFF',
      Policies: {
        PasswordPolicy: { MinimumLength: 8 },
        SignInPolicy: { AllowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP'] },
      },
      DeviceConfiguration: { DeviceOnlyRememberedOnUserPrompt: true },
      ...overrides,
    },
  });
}

function sentUpdate() {
  return cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input;
}

beforeEach(() => {
  cognitoMock.reset();
  iamMock.reset();
});

describe('getMfaConfig', () => {
  it('should map every MFA method and the passkey settings', async () => {
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({
      MfaConfiguration: 'OPTIONAL',
      SoftwareTokenMfaConfiguration: { Enabled: true },
      SmsMfaConfiguration: { SmsAuthenticationMessage: 'Code {####}' },
      EmailMfaConfiguration: { Message: 'Mail {####}', Subject: 'Code' },
      WebAuthnConfiguration: { RelyingPartyId: 'example.com', UserVerification: 'required' },
    });

    const mfaConfig = await getMfaConfig(client, POOL_ID);

    expect(mfaConfig).toEqual({
      mfaConfiguration: 'OPTIONAL',
      authenticatorAppsEnabled: true,
      smsEnabled: true,
      smsAuthenticationMessage: 'Code {####}',
      emailEnabled: true,
      emailMessage: 'Mail {####}',
      emailSubject: 'Code',
      webAuthn: { relyingPartyId: 'example.com', userVerification: 'required' },
    });
  });

  it('should report no methods and no passkeys for a new pool', async () => {
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({ MfaConfiguration: 'OFF' });

    const mfaConfig = await getMfaConfig(client, POOL_ID);

    expect(mfaConfig).toMatchObject({
      mfaConfiguration: 'OFF',
      authenticatorAppsEnabled: false,
      smsEnabled: false,
      emailEnabled: false,
      webAuthn: null,
    });
  });
});

describe('toEmailConfiguration', () => {
  it('should build the SES identity ARN and the FROM value with the sender name', () => {
    const configuration = toEmailConfiguration({
      sendingAccount: 'DEVELOPER',
      fromEmailAddress: 'noreply@example.com',
      fromSenderName: 'Example App',
      replyToEmailAddress: 'help@example.com',
      configurationSet: 'my-set',
    });

    expect(configuration).toEqual({
      EmailSendingAccount: 'DEVELOPER',
      SourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/noreply@example.com',
      From: 'Example App <noreply@example.com>',
      ReplyToEmailAddress: 'help@example.com',
      ConfigurationSet: 'my-set',
    });
  });

  it('should use the address alone as FROM without a sender name', () => {
    const configuration = toEmailConfiguration({
      sendingAccount: 'DEVELOPER',
      fromEmailAddress: 'noreply@example.com',
      fromSenderName: null,
      replyToEmailAddress: null,
      configurationSet: null,
    });

    expect(configuration.From).toBe('noreply@example.com');
    expect(configuration.ReplyToEmailAddress).toBeUndefined();
    expect(configuration.ConfigurationSet).toBeUndefined();
  });

  it('should keep only the reply-to address for Cognito email', () => {
    const configuration = toEmailConfiguration({
      sendingAccount: 'COGNITO_DEFAULT',
      replyToEmailAddress: 'help@example.com',
    });

    expect(configuration).toEqual({
      EmailSendingAccount: 'COGNITO_DEFAULT',
      ReplyToEmailAddress: 'help@example.com',
    });
  });
});

describe('setEmailConfiguration', () => {
  it('should change the email configuration and keep the other settings', async () => {
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    await setEmailConfiguration(client, POOL_ID, {
      sendingAccount: 'COGNITO_DEFAULT',
      replyToEmailAddress: null,
    });

    expect(sentUpdate()).toMatchObject({
      UserPoolId: POOL_ID,
      EmailConfiguration: { EmailSendingAccount: 'COGNITO_DEFAULT' },
      DeviceConfiguration: { DeviceOnlyRememberedOnUserPrompt: true },
    });
  });
});

describe('setSmsConfiguration', () => {
  it('should save an existing role with its external ID', async () => {
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    await setSmsConfiguration(context, POOL_ID, {
      role: { type: 'existing', arn: ROLE_ARN },
      externalId: 'lc-ext',
      snsRegion: 'us-east-1',
    });

    expect(iamMock.commandCalls(CreateRoleCommand)).toHaveLength(0);
    expect(sentUpdate()?.SmsConfiguration).toEqual({
      SnsCallerArn: ROLE_ARN,
      ExternalId: 'lc-ext',
      SnsRegion: 'us-east-1',
    });
  });

  it('should create a role that Cognito can assume with the external ID', async () => {
    // Arrange
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});
    iamMock.on(CreateRoleCommand).resolves({
      Role: {
        RoleName: 'lc-cog-auth-new',
        Arn: ROLE_ARN,
        Path: '/',
        RoleId: 'AROA1',
        CreateDate: new Date(),
      },
    });
    iamMock.on(PutRolePolicyCommand).resolves({});

    // Act
    await setSmsConfiguration(context, POOL_ID, {
      role: { type: 'new', name: 'lc-cog-auth-new' },
      externalId: 'lc-ext',
      snsRegion: 'us-east-1',
    });

    // Assert
    const createRole = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
    expect(createRole?.RoleName).toBe('lc-cog-auth-new');
    expect(JSON.parse(createRole?.AssumeRolePolicyDocument ?? '{}')).toEqual(
      JSON.parse(smsRoleTrustPolicy('lc-ext')),
    );
    expect(JSON.parse(smsRoleTrustPolicy('lc-ext')).Statement[0]).toMatchObject({
      Principal: { Service: 'cognito-idp.amazonaws.com' },
      Condition: { StringEquals: { 'sts:ExternalId': 'lc-ext' } },
    });
    const policy = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
    expect(policy?.PolicyName).toBe(SMS_ROLE_POLICY_NAME);
    expect(JSON.parse(policy?.PolicyDocument ?? '{}').Statement[0]).toMatchObject({
      Action: 'sns:Publish',
      Resource: '*',
    });
    expect(sentUpdate()?.SmsConfiguration?.SnsCallerArn).toBe(ROLE_ARN);
  });

  it('should delete the new role and report the error when the pool update fails', async () => {
    mockPool();
    const failure = Object.assign(new Error('Role does not have a trust relationship'), {
      name: 'InvalidSmsRoleTrustRelationshipException',
    });
    cognitoMock.on(UpdateUserPoolCommand).rejects(failure);
    iamMock.on(CreateRoleCommand).resolves({
      Role: { RoleName: 'r', Arn: ROLE_ARN, Path: '/', RoleId: 'AROA1', CreateDate: new Date() },
    });
    iamMock.on(PutRolePolicyCommand).resolves({});
    iamMock.on(DeleteRolePolicyCommand).resolves({});
    iamMock.on(DeleteRoleCommand).resolves({});

    const save = setSmsConfiguration(context, POOL_ID, {
      role: { type: 'new', name: 'lc-cog-auth-new' },
      externalId: 'lc-ext',
      snsRegion: 'us-east-1',
    });

    await expect(save).rejects.toThrow('Role does not have a trust relationship');
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: 'lc-cog-auth-new',
    });
  });
});

describe('setPasswordPolicy', () => {
  it('should replace the password policy and keep the sign-in policy', async () => {
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    await setPasswordPolicy(client, POOL_ID, {
      minimumLength: 12,
      requireNumbers: true,
      requireSymbols: false,
      requireUppercase: true,
      requireLowercase: false,
      temporaryPasswordValidityDays: 3,
      passwordHistorySize: null,
    });

    expect(sentUpdate()?.Policies).toEqual({
      PasswordPolicy: {
        MinimumLength: 12,
        RequireNumbers: true,
        RequireSymbols: false,
        RequireUppercase: true,
        RequireLowercase: false,
        TemporaryPasswordValidityDays: 3,
        PasswordHistorySize: undefined,
      },
      SignInPolicy: { AllowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP'] },
    });
  });
});

describe('setPasskeyConfiguration', () => {
  it('should set the passkey settings and keep the MFA methods', async () => {
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({
      MfaConfiguration: 'ON',
      SoftwareTokenMfaConfiguration: { Enabled: true },
    });
    cognitoMock.on(SetUserPoolMfaConfigCommand).resolves({});

    await setPasskeyConfiguration(client, POOL_ID, {
      userVerification: 'required',
      relyingPartyId: 'example.com',
    });

    expect(cognitoMock.commandCalls(SetUserPoolMfaConfigCommand)[0]?.args[0].input).toMatchObject({
      UserPoolId: POOL_ID,
      MfaConfiguration: 'ON',
      SoftwareTokenMfaConfiguration: { Enabled: true },
      WebAuthnConfiguration: { RelyingPartyId: 'example.com', UserVerification: 'required' },
    });
  });
});
