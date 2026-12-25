import {
  AddCustomAttributesCommand,
  CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  GetUserPoolMfaConfigCommand,
  SetUserPoolMfaConfigCommand,
  UpdateUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CognitoContext } from '../cognito-context.js';
import { createAuthenticationRoutes } from './routes.js';

const HTTP_NO_CONTENT = 204;
const POOL_ID = 'us-east-1_abc123';
const POOL_PATH = `/user-pools/${POOL_ID}`;

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
});
const context = {
  cognito: () => client,
  emulatorEndpoint: 'https://127.0.0.1:9297',
} as unknown as CognitoContext;
const routes = createAuthenticationRoutes(context);

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await routes.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseBody = response.status === HTTP_NO_CONTENT ? null : await response.json();
  return { status: response.status, body: responseBody as Record<string, unknown> | null };
}

function errorMessage(body: Record<string, unknown> | null): string {
  return (body?.error as { message?: string } | undefined)?.message ?? '';
}

const VALID_VERIFICATION = {
  defaultEmailOption: 'CONFIRM_WITH_CODE',
  emailSubject: 'Your code',
  emailMessage: 'Your code is {####}',
  smsMessage: 'Your code is {####}',
};

beforeEach(() => {
  cognitoMock.reset();
  cognitoMock.on(DescribeUserPoolCommand).resolves({
    UserPool: { Id: POOL_ID, Name: 'lc-cog-auth-pool', MfaConfiguration: 'OFF' },
  });
  cognitoMock.on(UpdateUserPoolCommand).resolves({});
  cognitoMock.on(GetUserPoolMfaConfigCommand).resolves({ MfaConfiguration: 'OFF' });
  cognitoMock.on(SetUserPoolMfaConfigCommand).resolves({});
  cognitoMock.on(AddCustomAttributesCommand).resolves({});
});

describe('Cognito authentication routes', () => {
  it('should answer the MFA configuration under "mfaConfig"', async () => {
    const response = await call(`${POOL_PATH}/mfa-config`);

    expect(response).toEqual({
      status: 200,
      body: {
        mfaConfig: {
          mfaConfiguration: 'OFF',
          authenticatorAppsEnabled: false,
          smsEnabled: false,
          smsAuthenticationMessage: null,
          emailEnabled: false,
          emailMessage: null,
          emailSubject: null,
          webAuthn: null,
        },
      },
    });
  });

  it('should refuse a malformed pool ID', async () => {
    const response = await call('/user-pools/not-a-pool/mfa-config');

    expect(response.status).toBe(400);
  });

  it.each([
    ['email-configuration', { sendingAccount: 'COGNITO_DEFAULT', replyToEmailAddress: null }],
    [
      'email-configuration',
      {
        sendingAccount: 'DEVELOPER',
        sourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/example.com',
        fromEmailAddress: 'noreply@example.com',
        loaded: {
          sendingAccount: 'COGNITO_DEFAULT',
          sourceArn: null,
          from: null,
          configurationSet: null,
        },
      },
    ],
    [
      'sms-configuration',
      {
        role: { type: 'existing', arn: 'arn:aws:iam::000000000000:role/lc-cog-auth' },
        externalId: 'lc-ext',
        snsRegion: 'us-east-1',
      },
    ],
    [
      'sms-configuration',
      {
        sendingService: 'EUMS_SMS',
        role: { type: 'existing', arn: 'arn:aws:iam::000000000000:role/lc-cog-auth' },
        originationIdentity: '+12065550100',
        configurationSet: null,
        loaded: null,
      },
    ],
    [
      'password-policy',
      {
        minimumLength: 8,
        requireNumbers: true,
        requireSymbols: true,
        requireUppercase: true,
        requireLowercase: true,
        temporaryPasswordValidityDays: 7,
        passwordHistorySize: 5,
      },
    ],
    ['passkey', { userVerification: 'preferred', relyingPartyId: 'example.com' }],
    ['sign-in-factors', { allowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP'] }],
    ['mfa', { enforcement: 'OPTIONAL', authenticatorApps: true, email: false }],
    ['device-tracking', { mode: 'opt-in', challengeRequiredOnNewDevice: false }],
    ['account-recovery', { enabled: true, deliveryMethod: 'email-then-sms' }],
    ['account-recovery', { enabled: false }],
    ['email-configuration', { replyToEmailAddress: 'help@example.com' }],
    ['password-policy', { minimumLength: 12 }],
    ['sign-in-factors', { allowedFirstAuthFactors: ['PASSWORD'], loaded: ['PASSWORD', 'X'] }],
    ['mfa', { enforcement: 'OFF' }],
    ['device-tracking', { mode: 'off' }],
    ['acr-configuration', { levels: { '2': null } }],
    ['message-templates/invitation', { emailSubject: 'Welcome' }],
    ['acr-configuration', { levels: { '1': 'urn:example:loa:1' } }],
    [
      'attribute-verification',
      { attributesToVerify: ['email'], attributesRequireVerificationBeforeUpdate: ['email'] },
    ],
    ['self-registration', { enabled: false }],
    ['message-templates/verification', VALID_VERIFICATION],
    [
      'message-templates/invitation',
      {
        emailSubject: 'Welcome',
        emailMessage: 'User {username}, code {####}',
        smsMessage: 'User {username}, code {####}',
      },
    ],
    ['message-templates/mfa', { smsMessage: 'Your code is {####}' }],
  ])('should save %s and answer 204', async (path, body) => {
    const response = await call(`${POOL_PATH}/${path}`, 'PUT', body);

    expect(response.status).toBe(HTTP_NO_CONTENT);
  });

  it('should add custom attributes and answer 204', async () => {
    const response = await call(`${POOL_PATH}/custom-attributes`, 'POST', {
      attributes: [
        { name: 'tenant', dataType: 'String', mutable: true, minimum: '1', maximum: '64' },
        { name: 'joined', dataType: 'DateTime', mutable: false, minimum: null, maximum: null },
      ],
    });

    expect(response.status).toBe(HTTP_NO_CONTENT);
  });

  it.each([
    ['a password length below 6', 'password-policy', { minimumLength: 5 }],
    [
      'a temporary password validity above 365 days',
      'password-policy',
      { temporaryPasswordValidityDays: 366 },
    ],
    ['a password history above 24', 'password-policy', { passwordHistorySize: 25 }],
  ])('should refuse %s', async (_label, path, override) => {
    const body = {
      minimumLength: 8,
      requireNumbers: true,
      requireSymbols: true,
      requireUppercase: true,
      requireLowercase: true,
      temporaryPasswordValidityDays: 7,
      passwordHistorySize: null,
      ...override,
    };

    const response = await call(`${POOL_PATH}/${path}`, 'PUT', body);

    expect(response.status).toBe(400);
    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)).toHaveLength(0);
  });

  it('should refuse choice-based sign-in without password sign-in', async () => {
    const response = await call(`${POOL_PATH}/sign-in-factors`, 'PUT', {
      allowedFirstAuthFactors: ['EMAIL_OTP'],
    });

    expect(response.status).toBe(400);
    expect(errorMessage(response.body)).toContain('Password sign-in cannot be removed');
  });

  it('should refuse self-service recovery without a delivery method', async () => {
    const response = await call(`${POOL_PATH}/account-recovery`, 'PUT', { enabled: true });

    expect(response.status).toBe(400);
  });

  it('should refuse an ACR value with a space', async () => {
    const response = await call(`${POOL_PATH}/acr-configuration`, 'PUT', {
      levels: { '1': 'not a uri' },
    });

    expect(response.status).toBe(400);
  });

  it('should refuse keeping the original value of an attribute Cognito does not verify', async () => {
    const response = await call(`${POOL_PATH}/attribute-verification`, 'PUT', {
      attributesToVerify: ['email'],
      attributesRequireVerificationBeforeUpdate: ['phone_number'],
    });

    expect(response.status).toBe(400);
  });

  it.each([
    ['a duplicate name', [{ name: 'a' }, { name: 'a' }]],
    ['a name with a space', [{ name: 'a b' }]],
    ['a minimum above the maximum', [{ name: 'a', minimum: '10', maximum: '5' }]],
    ['a String length above 2048', [{ name: 'a', maximum: '2049' }]],
    ['limits on a Boolean', [{ name: 'a', dataType: 'Boolean', maximum: '5' }]],
  ])('should refuse custom attributes with %s', async (_label, attributes) => {
    const body = {
      attributes: attributes.map((attribute) => ({
        dataType: 'String',
        mutable: true,
        minimum: null,
        maximum: null,
        ...attribute,
      })),
    };

    const response = await call(`${POOL_PATH}/custom-attributes`, 'POST', body);

    expect(response.status).toBe(400);
    expect(cognitoMock.commandCalls(AddCustomAttributesCommand)).toHaveLength(0);
  });

  it.each([
    ['an email message without {####}', { emailMessage: 'Your code is here' }],
    ['an SMS message without {####}', { smsMessage: 'Your code is here' }],
    [
      'a link message without a link placeholder',
      {
        defaultEmailOption: 'CONFIRM_WITH_LINK',
        emailSubjectByLink: 'Verify',
        emailMessageByLink: 'Click {####}',
      },
    ],
    ['a subject above 140 characters', { emailSubject: 'x'.repeat(141) }],
  ])('should refuse a verification message with %s', async (_label, override) => {
    const response = await call(`${POOL_PATH}/message-templates/verification`, 'PUT', {
      ...VALID_VERIFICATION,
      ...override,
    });

    expect(response.status).toBe(400);
  });

  it('should accept a verification link with its own link text', async () => {
    const response = await call(`${POOL_PATH}/message-templates/verification`, 'PUT', {
      ...VALID_VERIFICATION,
      defaultEmailOption: 'CONFIRM_WITH_LINK',
      emailSubjectByLink: 'Verify',
      emailMessageByLink: 'Click {##Confirm my address##}',
    });

    expect(response.status).toBe(HTTP_NO_CONTENT);
  });

  it.each([
    ['an email without {username}', { emailMessage: 'Your code is {####}' }],
    ['an SMS without {####}', { smsMessage: 'Hello {username}' }],
  ])('should refuse an invitation with %s', async (_label, override) => {
    const response = await call(`${POOL_PATH}/message-templates/invitation`, 'PUT', {
      emailSubject: 'Welcome',
      emailMessage: 'User {username}, code {####}',
      smsMessage: 'User {username}, code {####}',
      ...override,
    });

    expect(response.status).toBe(400);
  });

  it('should refuse a DEVELOPER email configuration with an invalid FROM address', async () => {
    const response = await call(`${POOL_PATH}/email-configuration`, 'PUT', {
      sendingAccount: 'DEVELOPER',
      fromEmailAddress: 'not-an-address',
      fromSenderName: null,
      replyToEmailAddress: null,
      configurationSet: null,
    });

    expect(response.status).toBe(400);
  });
});
