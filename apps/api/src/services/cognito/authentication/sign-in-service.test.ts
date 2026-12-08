import {
  CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  GetUserPoolMfaConfigCommand,
  SetUserPoolMfaConfigCommand,
  UpdateUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  setAccountRecovery,
  setAcrConfiguration,
  setDeviceTracking,
  setMfa,
  setSignInFactors,
  toAcrConfiguration,
  toRecoveryMechanisms,
} from './sign-in-service.js';

const POOL_ID = 'us-east-1_abc123';
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
});

function mockPool(): void {
  cognitoMock.on(DescribeUserPoolCommand).resolves({
    UserPool: {
      Id: POOL_ID,
      Name: 'lc-cog-auth-pool',
      MfaConfiguration: 'OFF',
      Policies: { PasswordPolicy: { MinimumLength: 12 } },
      AccountRecoverySetting: { RecoveryMechanisms: [{ Name: 'verified_email', Priority: 1 }] },
    },
  });
  cognitoMock.on(UpdateUserPoolCommand).resolves({});
}

function sentUpdate() {
  return cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input;
}

function sentMfaConfig() {
  return cognitoMock.commandCalls(SetUserPoolMfaConfigCommand)[0]?.args[0].input;
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('setSignInFactors', () => {
  it('should set the first factors and keep the password policy', async () => {
    mockPool();

    await setSignInFactors(client, POOL_ID, ['PASSWORD', 'EMAIL_OTP', 'WEB_AUTHN']);

    expect(sentUpdate()?.Policies).toEqual({
      PasswordPolicy: { MinimumLength: 12 },
      SignInPolicy: { AllowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP', 'WEB_AUTHN'] },
    });
  });
});

describe('setMfa', () => {
  it('should turn MFA off and keep the configured methods', async () => {
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({
      MfaConfiguration: 'ON',
      SoftwareTokenMfaConfiguration: { Enabled: true },
      WebAuthnConfiguration: { RelyingPartyId: 'example.com' },
    });
    cognitoMock.on(SetUserPoolMfaConfigCommand).resolves({});

    await setMfa(client, POOL_ID, { enforcement: 'OFF', authenticatorApps: false, email: false });

    expect(sentMfaConfig()).toMatchObject({
      MfaConfiguration: 'OFF',
      SoftwareTokenMfaConfiguration: { Enabled: true },
      WebAuthnConfiguration: { RelyingPartyId: 'example.com' },
    });
  });

  it('should turn email MFA on with the default message when it had none', async () => {
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({ MfaConfiguration: 'OFF' });
    cognitoMock.on(SetUserPoolMfaConfigCommand).resolves({});

    await setMfa(client, POOL_ID, {
      enforcement: 'OPTIONAL',
      authenticatorApps: true,
      email: true,
    });

    expect(sentMfaConfig()).toMatchObject({
      MfaConfiguration: 'OPTIONAL',
      SoftwareTokenMfaConfiguration: { Enabled: true },
      EmailMfaConfiguration: {},
    });
  });

  it('should keep the email MFA message and drop email MFA when it is turned off', async () => {
    cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({
      MfaConfiguration: 'OPTIONAL',
      EmailMfaConfiguration: { Message: 'Code {####}', Subject: 'Code' },
      SmsMfaConfiguration: { SmsConfiguration: { SnsCallerArn: 'arn:role' } },
    });
    cognitoMock.on(SetUserPoolMfaConfigCommand).resolves({});

    await setMfa(client, POOL_ID, { enforcement: 'ON', authenticatorApps: true, email: false });

    const input = sentMfaConfig();
    expect(input).toMatchObject({
      MfaConfiguration: 'ON',
      SmsMfaConfiguration: { SmsConfiguration: { SnsCallerArn: 'arn:role' } },
    });
    expect(input?.EmailMfaConfiguration).toBeUndefined();
  });
});

describe('setDeviceTracking', () => {
  it('should clear the device configuration for "Don\'t remember"', async () => {
    mockPool();

    await setDeviceTracking(client, POOL_ID, { mode: 'off', challengeRequiredOnNewDevice: true });

    expect(sentUpdate()?.DeviceConfiguration).toBeUndefined();
  });

  it.each([
    ['always', false],
    ['opt-in', true],
  ] as const)('should remember devices for "%s"', async (mode, onUserPrompt) => {
    mockPool();

    await setDeviceTracking(client, POOL_ID, { mode, challengeRequiredOnNewDevice: false });

    expect(sentUpdate()?.DeviceConfiguration).toEqual({
      ChallengeRequiredOnNewDevice: false,
      DeviceOnlyRememberedOnUserPrompt: onUserPrompt,
    });
  });
});

describe('toRecoveryMechanisms', () => {
  it.each([
    ['email-only', ['verified_email']],
    ['sms-only', ['verified_phone_number']],
    ['email-then-sms', ['verified_email', 'verified_phone_number']],
    ['sms-then-email', ['verified_phone_number', 'verified_email']],
  ] as const)('should order the mechanisms of "%s" by priority', (deliveryMethod, names) => {
    const mechanisms = toRecoveryMechanisms({ enabled: true, deliveryMethod });

    expect(mechanisms).toEqual(names.map((name, index) => ({ Name: name, Priority: index + 1 })));
  });

  it('should use admin_only alone when self-service recovery is off', () => {
    expect(toRecoveryMechanisms({ enabled: false })).toEqual([{ Name: 'admin_only', Priority: 1 }]);
  });
});

describe('setAccountRecovery', () => {
  it('should save the recovery mechanisms', async () => {
    mockPool();

    await setAccountRecovery(client, POOL_ID, { enabled: true, deliveryMethod: 'sms-only' });

    expect(sentUpdate()?.AccountRecoverySetting).toEqual({
      RecoveryMechanisms: [{ Name: 'verified_phone_number', Priority: 1 }],
    });
  });
});

describe('toAcrConfiguration', () => {
  it('should keep only the levels with a value', () => {
    expect(toAcrConfiguration({ '1': 'urn:example:1', '3': 'urn:example:3' })).toEqual({
      Level1: { AcrValue: 'urn:example:1' },
      Level3: { AcrValue: 'urn:example:3' },
    });
  });

  it('should leave the configuration out when no level has a value', () => {
    expect(toAcrConfiguration({})).toBeUndefined();
  });
});

describe('setAcrConfiguration', () => {
  it('should save the ACR values and keep the recovery setting', async () => {
    mockPool();

    await setAcrConfiguration(client, POOL_ID, { '2': 'urn:example:2' });

    expect(sentUpdate()).toMatchObject({
      AcrConfiguration: { Level2: { AcrValue: 'urn:example:2' } },
      AccountRecoverySetting: { RecoveryMechanisms: [{ Name: 'verified_email', Priority: 1 }] },
    });
  });
});
