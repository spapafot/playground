import {
  CognitoIdentityProviderClient,
  CreateUserPoolCommand,
  DeleteUserPoolCommand,
  UpdateUserPoolCommand,
  type VerifiedAttributeType,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  ListRolePoliciesCommand,
} from '@aws-sdk/client-iam';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createSesIdentity, deleteSesIdentity } from '../live-ses-identity.js';
import type { UserPoolDetail } from '../user-pool-mappers.js';
import type { MfaConfigDetail } from './mfa-config-mappers.js';
import { smsRoleTrustPolicy } from './sms-service.js';

const PREFIX = 'lc-cog-auth';
const EXTERNAL_ID = 'lc-cog-auth-external-id';
const HTTP_NO_CONTENT = 204;

function emulatorClients(): { cognito: CognitoIdentityProviderClient; iam: IAMClient } {
  const config = loadConfig();
  const session = new EmulatorConnection(config).getSession();
  const base = {
    endpoint: config.emulatorEndpoint,
    region: config.region,
    credentials: session.credentials,
    requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
  };
  return { cognito: new CognitoIdentityProviderClient(base), iam: new IAMClient(base) };
}

describeLive('Cognito authentication settings (live)', () => {
  const app = liveApp();
  let clients: ReturnType<typeof emulatorClients>;
  const poolIds: string[] = [];
  const roleNames: string[] = [];
  const senderAddress = `${uniqueName(PREFIX)}@example.com`;
  let senderArn = '';
  let poolPath = '';
  let smsRoleArn = '';

  async function send(method: string, path: string, body?: unknown) {
    const response = await app.request(`${poolPath}${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  async function save(method: string, path: string, body: unknown): Promise<void> {
    const response = await send(method, path, body);
    expect(response, `${method} ${path}`).toEqual({ status: HTTP_NO_CONTENT, body: null });
  }

  async function readPool(): Promise<UserPoolDetail> {
    const response = await send('GET', '');
    expect(response.status).toBe(200);
    return (response.body as { userPool: UserPoolDetail }).userPool;
  }

  async function readMfa(): Promise<MfaConfigDetail> {
    const response = await send('GET', '/mfa-config');
    expect(response.status).toBe(200);
    return (response.body as { mfaConfig: MfaConfigDetail }).mfaConfig;
  }

  async function createPool(tier?: 'LITE'): Promise<string> {
    const { UserPool } = await clients.cognito.send(
      new CreateUserPoolCommand({
        PoolName: uniqueName(PREFIX),
        UsernameAttributes: ['email'],
        AutoVerifiedAttributes: ['email'],
        UserPoolTier: tier,
      }),
    );
    const id = UserPool?.Id ?? '';
    poolIds.push(id);
    return id;
  }

  async function deleteRole(roleName: string): Promise<void> {
    const { PolicyNames } = await clients.iam.send(
      new ListRolePoliciesCommand({ RoleName: roleName }),
    );
    for (const policyName of PolicyNames ?? []) {
      await clients.iam.send(
        new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }),
      );
    }
    await clients.iam.send(new DeleteRoleCommand({ RoleName: roleName }));
  }

  beforeAll(async () => {
    clients = emulatorClients();
    poolPath = `/api/cognito/user-pools/${await createPool()}`;
    senderArn = await createSesIdentity(senderAddress);
  });

  afterAll(async () => {
    for (const poolId of poolIds) {
      await clients.cognito.send(new DeleteUserPoolCommand({ UserPoolId: poolId }));
    }
    for (const roleName of roleNames) await deleteRole(roleName);
    await deleteSesIdentity(senderAddress);
  });

  it('should save Cognito email and pass on the refusal of an SES identity Cognito may not use', async () => {
    await save('PUT', '/email-configuration', {
      sendingAccount: 'COGNITO_DEFAULT',
      replyToEmailAddress: 'help@example.com',
    });
    expect((await readPool()).emailConfiguration).toMatchObject({
      sendingAccount: 'COGNITO_DEFAULT',
      replyToEmailAddress: 'help@example.com',
    });

    // Since release 1.0.1111 the identity must exist in Amazon SES, be verified and allow
    // email.cognito-idp.amazonaws.com in its sending authorization policy. Playground has no SES
    // pages, so the save shows the emulator's refusal and keeps the pool's email settings.
    const refused = await send('PUT', '/email-configuration', {
      sendingAccount: 'DEVELOPER',
      fromEmailAddress: 'noreply@example.com',
      fromSenderName: 'Example App',
      replyToEmailAddress: null,
      configurationSet: 'lc-cog-auth-set',
    });

    expect(refused.status).toBe(400);
    expect(JSON.stringify(refused.body)).toContain(
      'Cognito is not allowed to use your email identity',
    );
    expect((await readPool()).emailConfiguration).toMatchObject({
      sendingAccount: 'COGNITO_DEFAULT',
      replyToEmailAddress: 'help@example.com',
    });
  });

  it('should refuse an SMS role that does not trust Cognito', async () => {
    const roleName = uniqueName(`${PREFIX}-untrusted`);
    const { Role } = await clients.iam.send(
      new CreateRoleCommand({
        RoleName: roleName,
        AssumeRolePolicyDocument: smsRoleTrustPolicy('another-external-id'),
      }),
    );
    roleNames.push(roleName);

    const response = await send('PUT', '/sms-configuration', {
      role: { type: 'existing', arn: Role?.Arn },
      externalId: EXTERNAL_ID,
      snsRegion: 'us-east-1',
    });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      error: { code: 'InvalidSmsRoleTrustRelationshipException' },
    });
  });

  it('should create a new SMS role and save it', async () => {
    const roleName = uniqueName(`${PREFIX}-sms`);
    roleNames.push(roleName);

    await save('PUT', '/sms-configuration', {
      role: { type: 'new', name: roleName },
      externalId: EXTERNAL_ID,
      snsRegion: 'us-east-1',
    });

    const sms = (await readPool()).smsConfiguration;
    expect(sms).toMatchObject({ externalId: EXTERNAL_ID, snsRegion: 'us-east-1' });
    expect(sms?.roleArn).toMatch(new RegExp(`:role/${roleName}$`));
    smsRoleArn = sms?.roleArn ?? '';
  });

  it('should send SMS messages with End User Messaging and switch back to Amazon SNS', async () => {
    // Act
    await save('PUT', '/sms-configuration', {
      sendingService: 'EUMS_SMS',
      originationIdentity: '+12065550100',
      configurationSet: 'lc-set',
      loaded: (await readPool()).smsConfiguration,
    });
    const withMessaging = (await readPool()).smsConfiguration;
    await save('PUT', '/sms-configuration', {
      sendingService: 'SNS',
      snsRegion: 'us-east-1',
      loaded: withMessaging,
    });
    const withSns = (await readPool()).smsConfiguration;

    // Assert
    expect(withMessaging).toMatchObject({
      sendingService: 'EUMS_SMS',
      roleArn: smsRoleArn,
      externalId: EXTERNAL_ID,
      originationIdentity: '+12065550100',
      configurationSet: 'lc-set',
    });
    expect(withSns).toMatchObject({
      sendingService: 'SNS',
      roleArn: smsRoleArn,
      externalId: EXTERNAL_ID,
      originationIdentity: null,
    });
  });

  it('should refuse a sender name after the pool went back to Cognito email', async () => {
    // Arrange: what the form read before the sender changed
    const loaded = {
      sendingAccount: 'DEVELOPER',
      sourceArn: 'arn:aws:ses:us-east-1:000000000000:identity/example.com',
      from: 'noreply@example.com',
      configurationSet: null,
    };

    // Act
    const refused = await send('PUT', '/email-configuration', { fromSenderName: 'Shop', loaded });

    // Assert
    expect(refused.status).toBe(409);
    expect((await readPool()).emailConfiguration).toMatchObject({
      sendingAccount: 'COGNITO_DEFAULT',
      from: null,
    });
  });

  it('should save the password policy with a password history', async () => {
    await save('PUT', '/password-policy', {
      minimumLength: 12,
      requireNumbers: true,
      requireSymbols: false,
      requireUppercase: true,
      requireLowercase: false,
      temporaryPasswordValidityDays: 3,
      passwordHistorySize: 5,
    });

    expect((await readPool()).passwordPolicy).toEqual({
      minimumLength: 12,
      requireNumbers: true,
      requireSymbols: false,
      requireUppercase: true,
      requireLowercase: false,
      temporaryPasswordValidityDays: 3,
      passwordHistorySize: 5,
    });
  });

  it('should save the passkey settings', async () => {
    await save('PUT', '/passkey', { userVerification: 'required', relyingPartyId: 'example.com' });

    expect((await readMfa()).webAuthn).toEqual({
      relyingPartyId: 'example.com',
      userVerification: 'required',
    });
  });

  it('should save the choice-based sign-in options', async () => {
    await save('PUT', '/sign-in-factors', {
      allowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP', 'SMS_OTP', 'WEB_AUTHN'],
    });

    expect((await readPool()).allowedFirstAuthFactors).toEqual([
      'PASSWORD',
      'EMAIL_OTP',
      'SMS_OTP',
      'WEB_AUTHN',
    ]);
  });

  it('should refuse email MFA while the pool sends its email with Cognito', async () => {
    const refused = await send('PUT', '/mfa', {
      enforcement: 'OPTIONAL',
      authenticatorApps: true,
      email: true,
    });

    expect(refused.status).toBe(400);
    expect(await readMfa()).toMatchObject({ mfaConfiguration: 'OFF', emailEnabled: false });
  });

  it('should save MFA with authenticator apps and email, with SMS from the SMS configuration', async () => {
    await save('PUT', '/email-configuration', {
      sendingAccount: 'DEVELOPER',
      sourceArn: senderArn,
      fromEmailAddress: senderAddress,
      fromSenderName: null,
      replyToEmailAddress: null,
      configurationSet: null,
    });

    await save('PUT', '/mfa', { enforcement: 'OPTIONAL', authenticatorApps: true, email: true });

    expect(await readMfa()).toMatchObject({
      mfaConfiguration: 'OPTIONAL',
      authenticatorAppsEnabled: true,
      emailEnabled: true,
      smsEnabled: true,
      webAuthn: { relyingPartyId: 'example.com', userVerification: 'required' },
    });
    expect((await readPool()).mfaConfiguration).toBe('OPTIONAL');
  });

  it('should refuse Cognito as the sender while email MFA is on', async () => {
    const refused = await send('PUT', '/email-configuration', {
      sendingAccount: 'COGNITO_DEFAULT',
    });

    expect(refused).toMatchObject({
      status: 400,
      body: { error: { message: expect.stringContaining('Email MFA needs Amazon SES') } },
    });
    expect((await readPool()).emailConfiguration).toMatchObject({ sendingAccount: 'DEVELOPER' });
    expect(await readMfa()).toMatchObject({ mfaConfiguration: 'OPTIONAL', emailEnabled: true });
  });

  it('should save device tracking', async () => {
    await save('PUT', '/device-tracking', { mode: 'opt-in', challengeRequiredOnNewDevice: false });
    expect((await readPool()).deviceConfiguration).toEqual({
      challengeRequiredOnNewDevice: false,
      deviceOnlyRememberedOnUserPrompt: true,
    });

    await save('PUT', '/device-tracking', { mode: 'off', challengeRequiredOnNewDevice: false });

    expect((await readPool()).deviceConfiguration).toBeNull();
  });

  it('should turn session tracking on, keep its limit and turn it off', async () => {
    const readTracking = async () => (await send('GET', '/session-tracking')).body;
    expect(await readTracking()).toEqual({
      sessionTracking: { isEnabled: false, maxSessionsPerUser: 20 },
    });

    await save('PUT', '/session-tracking', { isEnabled: true, maxSessionsPerUser: 5 });
    await save('PUT', '/session-tracking', { isEnabled: false });

    expect(await readTracking()).toEqual({
      sessionTracking: { isEnabled: false, maxSessionsPerUser: 5 },
    });
  });

  it('should save user account recovery', async () => {
    await save('PUT', '/account-recovery', { enabled: true, deliveryMethod: 'sms-then-email' });
    expect((await readPool()).accountRecovery).toEqual([
      { name: 'verified_phone_number', priority: 1 },
      { name: 'verified_email', priority: 2 },
    ]);

    await save('PUT', '/account-recovery', { enabled: false });

    expect((await readPool()).accountRecovery).toEqual([{ name: 'admin_only', priority: 1 }]);
  });

  it('should save and clear the ACR configuration', async () => {
    await save('PUT', '/acr-configuration', {
      levels: { '1': 'urn:example:loa:1', '3': 'urn:example:loa:3' },
    });
    expect((await readPool()).acrConfiguration).toEqual({
      '1': 'urn:example:loa:1',
      '3': 'urn:example:loa:3',
    });

    // Clearing puts every level back to its default name, which the detail leaves out
    await save('PUT', '/acr-configuration', { levels: { '1': null, '3': null } });

    expect((await readPool()).acrConfiguration).toEqual({});
  });

  it('should save attribute verification with phone numbers once SMS is configured', async () => {
    await save('PUT', '/attribute-verification', {
      attributesToVerify: ['email', 'phone_number'],
      attributesRequireVerificationBeforeUpdate: ['email'],
    });

    const pool = await readPool();
    expect([...pool.autoVerifiedAttributes].sort()).toEqual(['email', 'phone_number']);
    expect(pool.attributesRequireVerificationBeforeUpdate).toEqual(['email']);
  });

  it('should add custom attributes with their constraints', async () => {
    await save('POST', '/custom-attributes', {
      attributes: [
        { name: 'tenant', dataType: 'String', mutable: true, minimum: '1', maximum: '64' },
        { name: 'level', dataType: 'Number', mutable: false, minimum: '0', maximum: '10' },
        { name: 'joined', dataType: 'DateTime', mutable: true, minimum: null, maximum: null },
      ],
    });

    const custom = (await readPool()).schemaAttributes.filter((attribute) =>
      attribute.name.startsWith('custom:'),
    );
    expect(custom).toEqual([
      expect.objectContaining({ name: 'custom:tenant', dataType: 'String', minimum: '1' }),
      expect.objectContaining({ name: 'custom:level', mutable: false, maximum: '10' }),
      expect.objectContaining({ name: 'custom:joined', dataType: 'DateTime', minimum: null }),
    ]);
  });

  it('should refuse a custom attribute whose name the pool already has', async () => {
    const response = await send('POST', '/custom-attributes', {
      attributes: [
        { name: 'tenant', dataType: 'String', mutable: true, minimum: null, maximum: null },
      ],
    });

    expect(response.status).toBe(400);
  });

  it('should save self-registration', async () => {
    await save('PUT', '/self-registration', { enabled: false });

    expect((await readPool()).allowAdminCreateUserOnly).toBe(true);
  });

  it('should save the three message templates', async () => {
    await save('PUT', '/message-templates/verification', {
      defaultEmailOption: 'CONFIRM_WITH_LINK',
      emailSubject: 'Your code',
      emailMessage: 'Your code is {####}',
      emailSubjectByLink: 'Verify your email',
      emailMessageByLink: 'Click {##Verify Email##}',
      smsMessage: 'Your code is {####}',
    });
    await save('PUT', '/message-templates/invitation', {
      emailSubject: 'Welcome',
      emailMessage: 'User {username}, code {####}',
      smsMessage: 'User {username}, code {####}',
    });
    // MFA is on with SMS here: the MFA message must survive the MFA restore after the update
    await save('PUT', '/message-templates/mfa', { smsMessage: 'Sign-in code {####}' });

    const pool = await readPool();
    expect(pool.verificationMessageTemplate).toEqual({
      defaultEmailOption: 'CONFIRM_WITH_LINK',
      emailSubject: 'Your code',
      emailMessage: 'Your code is {####}',
      emailSubjectByLink: 'Verify your email',
      emailMessageByLink: 'Click {##Verify Email##}',
      smsMessage: 'Your code is {####}',
    });
    expect(pool.inviteMessageTemplate).toEqual({
      emailSubject: 'Welcome',
      emailMessage: 'User {username}, code {####}',
      smsMessage: 'User {username}, code {####}',
    });
    expect(pool.smsAuthenticationMessage).toBe('Sign-in code {####}');
    expect((await readMfa()).smsAuthenticationMessage).toBe('Sign-in code {####}');
  });

  it('should keep a new SMS role and the MFA message while MFA is on', async () => {
    // Arrange
    expect(await readMfa()).toMatchObject({ mfaConfiguration: 'OPTIONAL', smsEnabled: true });
    const roleName = uniqueName(`${PREFIX}-sms2`);
    roleNames.push(roleName);
    const otherExternalId = `${EXTERNAL_ID}-2`;

    // Act
    await save('PUT', '/sms-configuration', {
      role: { type: 'new', name: roleName },
      externalId: otherExternalId,
      snsRegion: 'us-east-1',
    });
    await save('PUT', '/message-templates/mfa', { smsMessage: 'Second sign-in code {####}' });

    // Assert
    const pool = await readPool();
    expect(pool.smsConfiguration?.roleArn).toMatch(new RegExp(`:role/${roleName}$`));
    expect(pool.smsConfiguration?.externalId).toBe(otherExternalId);
    expect(pool.smsAuthenticationMessage).toBe('Second sign-in code {####}');
    expect(await readMfa()).toMatchObject({
      mfaConfiguration: 'OPTIONAL',
      smsEnabled: true,
      smsAuthenticationMessage: 'Second sign-in code {####}',
    });
    smsRoleArn = pool.smsConfiguration?.roleArn ?? '';
  });

  it('should keep every other section, MFA included, when one section is saved', async () => {
    const before = await readPool();
    const mfaBefore = await readMfa();

    await save('PUT', '/password-policy', {
      minimumLength: 10,
      requireNumbers: false,
      requireSymbols: false,
      requireUppercase: false,
      requireLowercase: false,
      temporaryPasswordValidityDays: 7,
      passwordHistorySize: null,
    });

    const after = await readPool();
    expect(after.passwordPolicy.minimumLength).toBe(10);
    expect(after.passwordPolicy.passwordHistorySize).toBeNull();
    expect({ ...after, passwordPolicy: before.passwordPolicy, lastModifiedDate: null }).toEqual({
      ...before,
      lastModifiedDate: null,
    });
    expect(await readMfa()).toEqual(mfaBefore);
    expect(after.smsConfiguration?.roleArn).toBe(smsRoleArn);
  });

  it('should turn MFA off together with its methods and keep the passkey settings', async () => {
    const { webAuthn } = await readMfa();

    await save('PUT', '/mfa', { enforcement: 'OFF' });

    expect(await readMfa()).toMatchObject({
      mfaConfiguration: 'OFF',
      authenticatorAppsEnabled: false,
      emailEnabled: false,
      webAuthn,
    });
  });

  it('should save the passkey settings of a pool whose MFA an update turned off', async () => {
    // Arrange: UpdateUserPool without MfaConfiguration turns MFA off and keeps its methods stored
    await save('PUT', '/mfa', { enforcement: 'OPTIONAL', authenticatorApps: true });
    const userPoolId = poolPath.slice(poolPath.lastIndexOf('/') + 1);
    const current = await readPool();
    await clients.cognito.send(
      new UpdateUserPoolCommand({
        UserPoolId: userPoolId,
        AutoVerifiedAttributes: current.autoVerifiedAttributes as VerifiedAttributeType[],
      }),
    );
    expect(await readMfa()).toMatchObject({
      mfaConfiguration: 'OFF',
      authenticatorAppsEnabled: true,
    });

    // Act
    await save('PUT', '/passkey', { userVerification: 'preferred' });

    // Assert
    expect(await readMfa()).toMatchObject({
      mfaConfiguration: 'OFF',
      webAuthn: { relyingPartyId: 'example.com', userVerification: 'preferred' },
    });
  });

  it('should refuse choice-based sign-in and email MFA on a Lite pool', async () => {
    const pagePath = poolPath;
    poolPath = `/api/cognito/user-pools/${await createPool('LITE')}`;
    try {
      const signIn = await send('PUT', '/sign-in-factors', {
        allowedFirstAuthFactors: ['PASSWORD', 'EMAIL_OTP'],
      });
      const mfa = await send('PUT', '/mfa', {
        enforcement: 'OPTIONAL',
        authenticatorApps: false,
        email: true,
      });

      expect(signIn).toMatchObject({
        status: 400,
        body: { error: { code: 'FeatureUnavailableInTierException' } },
      });
      expect(mfa).toMatchObject({
        status: 400,
        body: { error: { code: 'FeatureUnavailableInTierException' } },
      });
    } finally {
      poolPath = pagePath;
    }
  });
});
