import {
  CognitoIdentityProviderClient,
  DescribeUserPoolClientCommand,
  DescribeUserPoolCommand,
  GetUserPoolMfaConfigCommand,
  SetUserPoolMfaConfigCommand,
  UpdateUserPoolClientCommand,
  UpdateUserPoolCommand,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  mergeUserPoolChanges,
  toRestoredMfaConfigInput,
  toUpdateUserPoolInput,
  updateMfaConfig,
  updateUserPool,
  updateUserPoolClient,
} from './user-pool-update.js';

const POOL_ID = 'us-east-1_abc123';

function createPool(overrides: Partial<UserPoolType> = {}): UserPoolType {
  return {
    Id: POOL_ID,
    Name: 'lc-cog-pool',
    Arn: `arn:aws:cognito-idp:us-east-1:000000000000:userpool/${POOL_ID}`,
    Policies: {
      PasswordPolicy: { MinimumLength: 10, RequireNumbers: true, TemporaryPasswordValidityDays: 7 },
      SignInPolicy: { AllowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP'] },
    },
    DeviceConfiguration: { ChallengeRequiredOnNewDevice: true },
    AutoVerifiedAttributes: ['email'],
    MfaConfiguration: 'OPTIONAL',
    AdminCreateUserConfig: {
      AllowAdminCreateUserOnly: true,
      UnusedAccountValidityDays: 7,
      InviteMessageTemplate: { EmailSubject: 'Welcome' },
    },
    EmailVerificationMessage: 'legacy',
    VerificationMessageTemplate: { DefaultEmailOption: 'CONFIRM_WITH_CODE' },
    UserPoolTier: 'ESSENTIALS',
    UserPoolTags: { 'aws:cloudformation:stack-name': 'lc-stack' },
    CreationDate: new Date('2026-11-20T10:00:00Z'),
    EstimatedNumberOfUsers: 3,
    ...overrides,
  };
}

describe('toUpdateUserPoolInput', () => {
  it('should carry every updatable setting and drop read-only and legacy members', () => {
    const input = toUpdateUserPoolInput(createPool());

    expect(input).toMatchObject({
      UserPoolId: POOL_ID,
      PoolName: 'lc-cog-pool',
      DeviceConfiguration: { ChallengeRequiredOnNewDevice: true },
      AutoVerifiedAttributes: ['email'],
      UserPoolTier: 'ESSENTIALS',
    });
    // MFA goes through SetUserPoolMfaConfig instead
    expect(input).not.toHaveProperty('MfaConfiguration');
    // They stay without being sent, and a request with a tag of AWS itself is refused
    expect(input).not.toHaveProperty('UserPoolTags');
    expect(input.AdminCreateUserConfig).toEqual({
      AllowAdminCreateUserOnly: true,
      InviteMessageTemplate: { EmailSubject: 'Welcome' },
    });
    expect(input).not.toHaveProperty('EmailVerificationMessage');
    expect(input).not.toHaveProperty('CreationDate');
    expect(input).not.toHaveProperty('EstimatedNumberOfUsers');
  });
});

describe('mergeUserPoolChanges', () => {
  it('should replace the password policy but keep the sign-in policy', () => {
    const current = toUpdateUserPoolInput(createPool());

    const merged = mergeUserPoolChanges(current, {
      Policies: { PasswordPolicy: { MinimumLength: 12 } },
    });

    expect(merged.Policies).toEqual({
      PasswordPolicy: { MinimumLength: 12 },
      SignInPolicy: { AllowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP'] },
    });
    expect(merged.DeviceConfiguration).toEqual({ ChallengeRequiredOnNewDevice: true });
  });

  it('should keep the invitation message when only self-registration changes', () => {
    const current = toUpdateUserPoolInput(createPool());

    const merged = mergeUserPoolChanges(current, {
      AdminCreateUserConfig: { AllowAdminCreateUserOnly: false },
    });

    expect(merged.AdminCreateUserConfig).toEqual({
      AllowAdminCreateUserOnly: false,
      InviteMessageTemplate: { EmailSubject: 'Welcome' },
    });
  });

  it('should clear a member that is set to undefined', () => {
    const current = toUpdateUserPoolInput(createPool());

    const merged = mergeUserPoolChanges(current, { DeviceConfiguration: undefined });

    expect(merged.DeviceConfiguration).toBeUndefined();
    expect(merged.UserPoolId).toBe(POOL_ID);
  });
});

describe('updateUserPool', () => {
  const cognitoMock = mockClient(CognitoIdentityProviderClient);
  const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

  beforeEach(() => cognitoMock.reset());

  it('should send the current settings back with the change applied', async () => {
    // Arrange
    cognitoMock
      .on(DescribeUserPoolCommand)
      .resolves({ UserPool: createPool({ MfaConfiguration: 'OFF' }) });
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    // Act
    await updateUserPool(client, POOL_ID, { PoolName: 'renamed' });

    // Assert
    const input = cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input;
    expect(input).toMatchObject({
      UserPoolId: POOL_ID,
      PoolName: 'renamed',
      Policies: { PasswordPolicy: { MinimumLength: 10 } },
      DeviceConfiguration: { ChallengeRequiredOnNewDevice: true },
    });
    expect(cognitoMock.commandCalls(SetUserPoolMfaConfigCommand)).toHaveLength(0);
  });

  it('should restore the MFA settings that UpdateUserPool turns off', async () => {
    // Arrange
    cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: createPool() });
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({
      MfaConfiguration: 'OPTIONAL',
      SoftwareTokenMfaConfiguration: { Enabled: true },
      WebAuthnConfiguration: { RelyingPartyId: 'example.com', UserVerification: 'preferred' },
    });
    cognitoMock.on(UpdateUserPoolCommand).resolves({});
    cognitoMock.on(SetUserPoolMfaConfigCommand).resolves({});

    // Act
    await updateUserPool(client, POOL_ID, { DeletionProtection: 'ACTIVE' });

    // Assert
    expect(cognitoMock.commandCalls(SetUserPoolMfaConfigCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      MfaConfiguration: 'OPTIONAL',
      SoftwareTokenMfaConfiguration: { Enabled: true },
      WebAuthnConfiguration: { RelyingPartyId: 'example.com', UserVerification: 'preferred' },
    });
  });
});

describe('updateUserPool when the MFA settings cannot be restored', () => {
  const cognitoMock = mockClient(CognitoIdentityProviderClient);
  const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });
  const mfaBefore = {
    MfaConfiguration: 'ON' as const,
    EmailMfaConfiguration: { Message: 'Code {####}' },
  };
  let refusal: Error;

  beforeEach(() => {
    refusal = new Error('Email MFA is not available for the LITE pricing tier');
    cognitoMock.reset();
    cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: createPool() });
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves(mfaBefore);
    cognitoMock.on(UpdateUserPoolCommand).resolves({});
  });

  it('should put the settings back, turn MFA on again and report the first error', async () => {
    // Arrange
    cognitoMock.on(SetUserPoolMfaConfigCommand).rejectsOnce(refusal).resolves({});

    // Act
    const save = updateUserPool(client, POOL_ID, { UserPoolTier: 'LITE' });

    // Assert
    await expect(save).rejects.toThrow(/^Email MFA is not available for the LITE pricing tier$/);
    const tiers = cognitoMock
      .commandCalls(UpdateUserPoolCommand)
      .map((call) => call.args[0].input.UserPoolTier);
    expect(tiers).toEqual(['LITE', 'ESSENTIALS']);
    expect(cognitoMock.commandCalls(SetUserPoolMfaConfigCommand)[1]?.args[0].input).toMatchObject({
      UserPoolId: POOL_ID,
      ...mfaBefore,
    });
  });

  it('should say that MFA may be off when it cannot be turned on again', async () => {
    cognitoMock.on(SetUserPoolMfaConfigCommand).rejects(refusal);

    const save = updateUserPool(client, POOL_ID, { UserPoolTier: 'LITE' });

    await expect(save).rejects.toThrow(
      'Email MFA is not available for the LITE pricing tier. Multi-factor authentication of this user pool may be off now.',
    );
  });
});

describe('updateUserPool with changes worked out from the current settings', () => {
  const cognitoMock = mockClient(CognitoIdentityProviderClient);
  const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

  beforeEach(() => cognitoMock.reset());

  it('should give the freshly read settings to the function', async () => {
    cognitoMock
      .on(DescribeUserPoolCommand)
      .resolves({ UserPool: createPool({ MfaConfiguration: 'OFF' }) });
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    await updateUserPool(client, POOL_ID, ({ AutoVerifiedAttributes = [] }) => ({
      AutoVerifiedAttributes: [...AutoVerifiedAttributes, 'phone_number'],
    }));

    expect(
      cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input.AutoVerifiedAttributes,
    ).toEqual(['email', 'phone_number']);
  });
});

describe('toRestoredMfaConfigInput', () => {
  const smsBefore = {
    SnsCallerArn: 'arn:aws:iam::000000000000:role/old-sms',
    ExternalId: 'old',
  };

  it('should restore SMS MFA with the SMS settings of the update, not the old ones', () => {
    // Arrange: SMS MFA was on with the old role and message; the update changes both
    const mfaBefore = {
      MfaConfiguration: 'ON' as const,
      SmsMfaConfiguration: { SmsAuthenticationMessage: 'Old {####}', SmsConfiguration: smsBefore },
      SoftwareTokenMfaConfiguration: { Enabled: true },
    };
    const newSms = { SnsCallerArn: 'arn:aws:iam::000000000000:role/new-sms', ExternalId: 'new' };

    // Act
    const input = toRestoredMfaConfigInput(POOL_ID, mfaBefore, {
      UserPoolId: POOL_ID,
      SmsConfiguration: newSms,
      SmsAuthenticationMessage: 'New {####}',
    });

    // Assert
    expect(input).toEqual({
      UserPoolId: POOL_ID,
      MfaConfiguration: 'ON',
      SmsMfaConfiguration: { SmsConfiguration: newSms, SmsAuthenticationMessage: 'New {####}' },
      SoftwareTokenMfaConfiguration: { Enabled: true },
    });
  });

  it('should drop SMS MFA when the update leaves no SMS configuration', () => {
    const mfaBefore = {
      MfaConfiguration: 'OPTIONAL' as const,
      SmsMfaConfiguration: { SmsAuthenticationMessage: 'Old {####}', SmsConfiguration: smsBefore },
      SoftwareTokenMfaConfiguration: { Enabled: true },
    };

    const input = toRestoredMfaConfigInput(POOL_ID, mfaBefore, { UserPoolId: POOL_ID });

    expect(input.SmsMfaConfiguration).toBeUndefined();
    expect(input.SoftwareTokenMfaConfiguration).toEqual({ Enabled: true });
  });

  it('should not add SMS MFA that was not on before', () => {
    const input = toRestoredMfaConfigInput(
      POOL_ID,
      { MfaConfiguration: 'ON', SoftwareTokenMfaConfiguration: { Enabled: true } },
      { UserPoolId: POOL_ID, SmsConfiguration: smsBefore },
    );

    expect(input.SmsMfaConfiguration).toBeUndefined();
  });
});

describe('updateMfaConfig', () => {
  const cognitoMock = mockClient(CognitoIdentityProviderClient);
  const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

  beforeEach(() => cognitoMock.reset());

  it('should keep the passkey settings when MFA changes', async () => {
    // Arrange
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({
      MfaConfiguration: 'OFF',
      WebAuthnConfiguration: { RelyingPartyId: 'example.com', UserVerification: 'required' },
    });
    cognitoMock.on(SetUserPoolMfaConfigCommand).resolves({});

    // Act
    await updateMfaConfig(client, POOL_ID, {
      MfaConfiguration: 'ON',
      SoftwareTokenMfaConfiguration: { Enabled: true },
    });

    // Assert
    expect(cognitoMock.commandCalls(SetUserPoolMfaConfigCommand)[0]?.args[0].input).toMatchObject({
      UserPoolId: POOL_ID,
      MfaConfiguration: 'ON',
      SoftwareTokenMfaConfiguration: { Enabled: true },
      WebAuthnConfiguration: { RelyingPartyId: 'example.com', UserVerification: 'required' },
    });
  });
});

describe('updateUserPoolClient', () => {
  const cognitoMock = mockClient(CognitoIdentityProviderClient);
  const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

  beforeEach(() => cognitoMock.reset());

  it('should keep the OAuth settings when only the name changes', async () => {
    // Arrange
    cognitoMock.on(DescribeUserPoolClientCommand).resolves({
      UserPoolClient: {
        UserPoolId: POOL_ID,
        ClientId: 'client-1',
        ClientName: 'web',
        ClientSecret: 'secret',
        CreationDate: new Date('2026-11-20T10:00:00Z'),
        AllowedOAuthFlows: ['code'],
        CallbackURLs: ['https://example.com/callback'],
        ExplicitAuthFlows: ['ALLOW_USER_AUTH'],
      },
    });
    cognitoMock
      .on(UpdateUserPoolClientCommand)
      .resolves({ UserPoolClient: { ClientId: 'client-1', ClientName: 'renamed' } });

    // Act
    const updated = await updateUserPoolClient(client, POOL_ID, 'client-1', {
      ClientName: 'renamed',
    });

    // Assert
    const input = cognitoMock.commandCalls(UpdateUserPoolClientCommand)[0]?.args[0].input;
    expect(input).toMatchObject({
      UserPoolId: POOL_ID,
      ClientId: 'client-1',
      ClientName: 'renamed',
      AllowedOAuthFlows: ['code'],
      CallbackURLs: ['https://example.com/callback'],
      ExplicitAuthFlows: ['ALLOW_USER_AUTH'],
    });
    expect(input).not.toHaveProperty('ClientSecret');
    expect(input).not.toHaveProperty('CreationDate');
    expect(updated.ClientName).toBe('renamed');
  });
});
