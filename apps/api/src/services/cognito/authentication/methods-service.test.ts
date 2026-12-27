import {
  CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  GetUserPoolMfaConfigCommand,
  SetUserPoolMfaConfigCommand,
  UpdateUserPoolCommand,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  getMfaConfig,
  setEmailConfiguration,
  setPasskeyConfiguration,
  setPasswordPolicy,
  toEmailConfiguration,
} from './methods-service.js';

const POOL_ID = 'us-east-1_abc123';
const credentials = { accessKeyId: 'key', secretAccessKey: 'secret' };
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1', credentials });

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

describe('toEmailConfiguration with a stored configuration', () => {
  const DOMAIN_ARN = 'arn:aws:ses:us-east-1:000000000000:identity/example.com';
  const stored = {
    EmailSendingAccount: 'DEVELOPER',
    SourceArn: DOMAIN_ARN,
    From: 'Example App <noreply@example.com>',
    ReplyToEmailAddress: 'help@example.com',
    ConfigurationSet: 'my-set',
  } as const;

  it('should keep the domain identity and the sender when another setting changes', () => {
    expect(toEmailConfiguration({ replyToEmailAddress: null }, stored)).toEqual({
      ...stored,
      ReplyToEmailAddress: undefined,
    });
  });

  it('should keep the domain identity for another address of the domain', () => {
    expect(toEmailConfiguration({ fromEmailAddress: 'hello@mail.example.com' }, stored)).toEqual({
      ...stored,
      From: 'Example App <hello@mail.example.com>',
    });
  });

  it('should use the identity of an address outside the stored one', () => {
    expect(toEmailConfiguration({ fromEmailAddress: 'hello@example.org' }, stored)).toMatchObject({
      SourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/hello@example.org',
      From: 'Example App <hello@example.org>',
    });
  });

  it('should keep the address when only the sender name goes', () => {
    expect(toEmailConfiguration({ fromSenderName: null }, stored)).toMatchObject({
      SourceArn: DOMAIN_ARN,
      From: 'noreply@example.com',
    });
  });

  it('should keep the custom FROM address of Cognito email', () => {
    const cognitoEmail = {
      EmailSendingAccount: 'COGNITO_DEFAULT',
      SourceArn: DOMAIN_ARN,
      From: 'noreply@example.com',
    } as const;

    expect(toEmailConfiguration({ replyToEmailAddress: 'help@example.com' }, cognitoEmail)).toEqual(
      { ...cognitoEmail, ReplyToEmailAddress: 'help@example.com' },
    );
  });

  it('should drop the Amazon SES settings when Cognito sends the email', () => {
    expect(toEmailConfiguration({ sendingAccount: 'COGNITO_DEFAULT' }, stored)).toEqual({
      EmailSendingAccount: 'COGNITO_DEFAULT',
      ReplyToEmailAddress: 'help@example.com',
    });
  });

  it('should refuse Amazon SES without a FROM address', () => {
    expect(() => toEmailConfiguration({ sendingAccount: 'DEVELOPER' }, {})).toThrow(
      'needs a FROM email address',
    );
  });
});

describe('setEmailConfiguration', () => {
  beforeEach(() => {
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({ MfaConfiguration: 'OFF' });
  });

  it('should refuse the sender of Cognito while email MFA is on, before anything changes', async () => {
    mockPool({ EmailConfiguration: { EmailSendingAccount: 'DEVELOPER' } });
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({
      MfaConfiguration: 'OPTIONAL',
      EmailMfaConfiguration: {},
    });

    const save = setEmailConfiguration(client, POOL_ID, { sendingAccount: 'COGNITO_DEFAULT' });

    await expect(save).rejects.toThrow('Email MFA needs Amazon SES.');
    expect(sentUpdate()).toBeUndefined();
  });

  it('should accept the sender of Cognito while MFA is off, whatever methods are stored', async () => {
    mockPool({ EmailConfiguration: { EmailSendingAccount: 'DEVELOPER' } });
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({
      MfaConfiguration: 'OFF',
      EmailMfaConfiguration: {},
    });
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    await setEmailConfiguration(client, POOL_ID, { sendingAccount: 'COGNITO_DEFAULT' });

    expect(sentUpdate()?.EmailConfiguration?.EmailSendingAccount).toBe('COGNITO_DEFAULT');
  });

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

  describe('with a sender that was changed elsewhere', () => {
    const DOMAIN_ARN = 'arn:aws:ses:us-east-1:000000000000:identity/example.com';
    const opened = {
      sendingAccount: 'DEVELOPER',
      sourceArn: DOMAIN_ARN,
      from: 'noreply@example.com',
      configurationSet: null,
    };
    const nowCognito = {
      sendingAccount: 'COGNITO_DEFAULT',
      sourceArn: null,
      from: null,
      configurationSet: null,
    };

    beforeEach(() => {
      mockPool({ EmailConfiguration: { EmailSendingAccount: 'COGNITO_DEFAULT' } });
      cognitoMock.on(UpdateUserPoolCommand).resolves({});
    });

    it('should refuse a sender name of a pool that sends with Cognito now', async () => {
      const save = setEmailConfiguration(client, POOL_ID, { fromSenderName: 'Shop' }, opened);

      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(sentUpdate()).toBeUndefined();
    });

    it('should save the reply-to address, which does not depend on the sender', async () => {
      const reply = { replyToEmailAddress: 'help@example.com' };

      await setEmailConfiguration(client, POOL_ID, reply, opened);

      expect(sentUpdate()?.EmailConfiguration).toEqual({
        EmailSendingAccount: 'COGNITO_DEFAULT',
        ReplyToEmailAddress: 'help@example.com',
      });
    });

    it('should put the whole sender back with its SES identity', async () => {
      const whole = {
        sendingAccount: 'DEVELOPER',
        sourceArn: DOMAIN_ARN,
        fromEmailAddress: 'noreply@example.com',
        fromSenderName: 'Shop',
        configurationSet: null,
      } as const;

      await setEmailConfiguration(client, POOL_ID, whole, nowCognito);

      expect(sentUpdate()?.EmailConfiguration).toEqual({
        EmailSendingAccount: 'DEVELOPER',
        SourceArn: DOMAIN_ARN,
        From: 'Shop <noreply@example.com>',
      });
    });
  });
});

describe('setPasswordPolicy', () => {
  it('should keep the settings that the request leaves out', async () => {
    mockPool({
      Policies: {
        PasswordPolicy: { MinimumLength: 8, RequireSymbols: true, PasswordHistorySize: 4 },
      },
    });
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    await setPasswordPolicy(client, POOL_ID, { minimumLength: 12 });

    expect(sentUpdate()?.Policies?.PasswordPolicy).toEqual({
      MinimumLength: 12,
      RequireSymbols: true,
      PasswordHistorySize: 4,
    });
  });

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
  it('should keep the settings that the form does not show', async () => {
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({
      MfaConfiguration: 'OFF',
      WebAuthnConfiguration: {
        RelyingPartyId: 'example.com',
        UserVerification: 'preferred',
        FactorConfiguration: 'MULTI_FACTOR_WITH_USER_VERIFICATION',
      },
    });
    cognitoMock.on(SetUserPoolMfaConfigCommand).resolves({});

    await setPasskeyConfiguration(client, POOL_ID, { userVerification: 'required' });

    expect(
      cognitoMock.commandCalls(SetUserPoolMfaConfigCommand)[0]?.args[0].input.WebAuthnConfiguration,
    ).toEqual({
      RelyingPartyId: 'example.com',
      UserVerification: 'required',
      FactorConfiguration: 'MULTI_FACTOR_WITH_USER_VERIFICATION',
    });
  });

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
