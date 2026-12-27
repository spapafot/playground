import {
  CognitoIdentityProviderClient,
  DescribeUserPoolClientCommand,
  DescribeUserPoolCommand,
  GetUserPoolMfaConfigCommand,
  SetUserPoolMfaConfigCommand,
  type SetUserPoolMfaConfigCommandInput,
  UpdateUserPoolClientCommand,
  UpdateUserPoolCommand,
  type UpdateUserPoolCommandInput,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  mergeUserPoolChanges,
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

describe('two saves of one user pool at the same time', () => {
  const cognitoMock = mockClient(CognitoIdentityProviderClient);
  const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });
  let pool: UserPoolType;

  beforeEach(() => {
    cognitoMock.reset();
    pool = createPool();
    // As Cognito: an update without MfaConfiguration turns MFA off
    cognitoMock.on(DescribeUserPoolCommand).callsFake(() => ({ UserPool: pool }));
    cognitoMock
      .on(GetUserPoolMfaConfigCommand)
      .callsFake(() => ({ MfaConfiguration: pool.MfaConfiguration }));
    cognitoMock.on(UpdateUserPoolCommand).callsFake((input: UpdateUserPoolCommandInput) => {
      pool = { ...pool, ...input, MfaConfiguration: input.MfaConfiguration ?? 'OFF' };
      return {};
    });
    cognitoMock
      .on(SetUserPoolMfaConfigCommand)
      .callsFake((input: SetUserPoolMfaConfigCommandInput) => {
        pool = { ...pool, MfaConfiguration: input.MfaConfiguration };
        return {};
      });
  });

  it('should keep MFA on and both changes', async () => {
    // Act
    await Promise.all([
      updateUserPool(client, POOL_ID, { DeletionProtection: 'ACTIVE' }),
      updateUserPool(client, POOL_ID, { AutoVerifiedAttributes: ['phone_number'] }),
      updateMfaConfig(client, POOL_ID, {
        WebAuthnConfiguration: { RelyingPartyId: 'example.com' },
      }),
    ]);

    // Assert
    expect(pool).toMatchObject({
      MfaConfiguration: 'OPTIONAL',
      DeletionProtection: 'ACTIVE',
      AutoVerifiedAttributes: ['phone_number'],
    });
  });

  it('should save the second one after the first was refused', async () => {
    // Arrange
    cognitoMock
      .on(UpdateUserPoolCommand, { PoolName: 'refused' })
      .rejects(new Error('Not this name'));

    // Act
    const results = await Promise.allSettled([
      updateUserPool(client, POOL_ID, { PoolName: 'refused' }),
      updateUserPool(client, POOL_ID, { PoolName: 'accepted' }),
    ]);

    // Assert
    expect(results.map(({ status }) => status)).toEqual(['rejected', 'fulfilled']);
    expect(pool).toMatchObject({ Name: 'lc-cog-pool', MfaConfiguration: 'OPTIONAL' });
    expect(cognitoMock.commandCalls(UpdateUserPoolCommand).at(-1)?.args[0].input.PoolName).toBe(
      'accepted',
    );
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

describe('updateUserPool of a pool with an SMS configuration', () => {
  const cognitoMock = mockClient(CognitoIdentityProviderClient);
  const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

  beforeEach(() => {
    cognitoMock.reset();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});
  });

  it.each([
    ['Amazon SNS', { SnsCallerArn: 'arn:aws:iam::000000000000:role/sms', ExternalId: 'id' }],
    ['AWS End User Messaging', { EumsSms: { CallerArn: 'arn:aws:iam::000000000000:role/sms' } }],
  ])('should keep MFA on in the same request with %s', async (_service, smsConfiguration) => {
    // Arrange
    cognitoMock.on(DescribeUserPoolCommand).resolves({
      UserPool: createPool({ MfaConfiguration: 'ON', SmsConfiguration: smsConfiguration }),
    });

    // Act
    await updateUserPool(client, POOL_ID, { SmsAuthenticationMessage: 'New {####}' });

    // Assert
    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input).toMatchObject({
      MfaConfiguration: 'ON',
      SmsConfiguration: smsConfiguration,
      SmsAuthenticationMessage: 'New {####}',
    });
    expect(cognitoMock.commandCalls(SetUserPoolMfaConfigCommand)).toHaveLength(0);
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

describe('updateMfaConfig while MFA is off', () => {
  const cognitoMock = mockClient(CognitoIdentityProviderClient);
  const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

  beforeEach(() => {
    cognitoMock.reset();
    cognitoMock.on(SetUserPoolMfaConfigCommand).resolves({});
    // An UpdateUserPool of the CLI turns MFA off and keeps the methods
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({
      MfaConfiguration: 'OFF',
      SoftwareTokenMfaConfiguration: { Enabled: true },
      EmailMfaConfiguration: { Subject: 'Code' },
    });
  });

  function sentInput() {
    return cognitoMock.commandCalls(SetUserPoolMfaConfigCommand)[0]?.args[0].input;
  }

  it('should save the passkey settings without the stored methods, which are refused', async () => {
    await updateMfaConfig(client, POOL_ID, {
      WebAuthnConfiguration: { RelyingPartyId: 'example.com' },
    });

    expect(sentInput()).toEqual({
      UserPoolId: POOL_ID,
      MfaConfiguration: 'OFF',
      WebAuthnConfiguration: { RelyingPartyId: 'example.com' },
    });
  });

  it('should turn MFA on with the stored methods', async () => {
    await updateMfaConfig(client, POOL_ID, { MfaConfiguration: 'OPTIONAL' });

    expect(sentInput()).toMatchObject({
      MfaConfiguration: 'OPTIONAL',
      SoftwareTokenMfaConfiguration: { Enabled: true },
      EmailMfaConfiguration: { Subject: 'Code' },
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
