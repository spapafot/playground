import {
  CreateAccountAliasCommand,
  DeleteAccountAliasCommand,
  DeleteAccountPasswordPolicyCommand,
  GetAccountPasswordPolicyCommand,
  GetAccountSummaryCommand,
  IAMClient,
  ListAccountAliasesCommand,
  SetSecurityTokenServicePreferencesCommand,
  UpdateAccountPasswordPolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestIamContext, iamError, withApiErrors } from '../iam-test-context.js';
import { createAccountSettingsRoutes } from './routes.js';

const iamMock = mockClient(IAMClient);
const CUSTOM_POLICY = {
  minimumPasswordLength: 12,
  requireUppercaseCharacters: true,
  requireLowercaseCharacters: true,
  requireNumbers: false,
  requireSymbols: true,
  maxPasswordAge: 90,
  hardExpiry: true,
  allowUsersToChangePassword: true,
  passwordReusePrevention: 5,
};

function routes() {
  return withApiErrors(createAccountSettingsRoutes(createTestIamContext()));
}

beforeEach(() => {
  iamMock.reset();
});

describe('IAM account settings routes', () => {
  describe('account alias', () => {
    it('should answer null when the account has no alias', async () => {
      iamMock.on(ListAccountAliasesCommand).resolves({ AccountAliases: [] });

      const response = await callRoute(routes(), '/account-alias');

      expect(response).toEqual({ status: 200, body: { alias: null } });
    });

    it('should create the alias, which replaces the old one', async () => {
      iamMock.on(CreateAccountAliasCommand).resolves({});

      const response = await callRoute(routes(), '/account-alias', 'PUT', { alias: 'my-team' });

      expect(response.status).toBe(204);
      expect(iamMock.commandCalls(CreateAccountAliasCommand)[0]?.args[0].input).toEqual({
        AccountAlias: 'my-team',
      });
    });

    it.each(['ab', 'My-team', '-team', 'team-', 'a--b'])(
      'should refuse the alias %s before calling IAM',
      async (alias) => {
        const response = await callRoute(routes(), '/account-alias', 'PUT', { alias });

        expect(response.status).toBe(400);
        expect(iamMock.commandCalls(CreateAccountAliasCommand)).toHaveLength(0);
      },
    );

    it('should delete the current alias by its name', async () => {
      iamMock.on(ListAccountAliasesCommand).resolves({ AccountAliases: ['my-team'] });
      iamMock.on(DeleteAccountAliasCommand).resolves({});

      const response = await callRoute(routes(), '/account-alias', 'DELETE');

      expect(response.status).toBe(204);
      expect(iamMock.commandCalls(DeleteAccountAliasCommand)[0]?.args[0].input).toEqual({
        AccountAlias: 'my-team',
      });
    });
  });

  describe('password policy', () => {
    it('should answer null while the account uses the IAM default', async () => {
      iamMock
        .on(GetAccountPasswordPolicyCommand)
        .rejects(iamError('NoSuchEntityException', 404, 'The account policy cannot be found.'));

      const response = await callRoute(routes(), '/password-policy');

      expect(response).toEqual({ status: 200, body: { passwordPolicy: null } });
    });

    it('should leave out the expiry and reuse settings that are off', async () => {
      iamMock.on(GetAccountPasswordPolicyCommand).resolves({
        PasswordPolicy: {
          MinimumPasswordLength: 8,
          RequireSymbols: true,
          ExpirePasswords: false,
          AllowUsersToChangePassword: true,
        },
      });

      const response = await callRoute(routes(), '/password-policy');

      expect(response.body).toEqual({
        passwordPolicy: {
          minimumPasswordLength: 8,
          requireUppercaseCharacters: false,
          requireLowercaseCharacters: false,
          requireNumbers: false,
          requireSymbols: true,
          maxPasswordAge: null,
          hardExpiry: false,
          allowUsersToChangePassword: true,
          passwordReusePrevention: null,
        },
      });
    });

    it('should send every setting of a custom policy', async () => {
      iamMock.on(UpdateAccountPasswordPolicyCommand).resolves({});

      const response = await callRoute(routes(), '/password-policy', 'PUT', CUSTOM_POLICY);

      expect(response.status).toBe(204);
      expect(iamMock.commandCalls(UpdateAccountPasswordPolicyCommand)[0]?.args[0].input).toEqual({
        MinimumPasswordLength: 12,
        RequireUppercaseCharacters: true,
        RequireLowercaseCharacters: true,
        RequireNumbers: false,
        RequireSymbols: true,
        MaxPasswordAge: 90,
        HardExpiry: true,
        AllowUsersToChangePassword: true,
        PasswordReusePrevention: 5,
      });
    });

    describe('when the policy changed since the page was opened', () => {
      it('should keep the settings that the user left alone', async () => {
        // Arrange: meanwhile the policy asks for longer passwords and numbers
        iamMock.on(GetAccountPasswordPolicyCommand).resolves({
          PasswordPolicy: {
            MinimumPasswordLength: 16,
            RequireNumbers: true,
            RequireSymbols: true,
            ExpirePasswords: true,
            MaxPasswordAge: 30,
            HardExpiry: true,
          },
        });
        iamMock.on(UpdateAccountPasswordPolicyCommand).resolves({});

        // Act
        const response = await callRoute(routes(), '/password-policy', 'PUT', {
          ...CUSTOM_POLICY,
          passwordReusePrevention: 10,
          loaded: CUSTOM_POLICY,
        });

        // Assert
        expect(response.status).toBe(204);
        expect(iamMock.commandCalls(UpdateAccountPasswordPolicyCommand)[0]?.args[0].input).toEqual({
          MinimumPasswordLength: 16,
          RequireUppercaseCharacters: false,
          RequireLowercaseCharacters: false,
          RequireNumbers: true,
          RequireSymbols: true,
          MaxPasswordAge: 30,
          HardExpiry: true,
          AllowUsersToChangePassword: false,
          PasswordReusePrevention: 10,
        });
      });

      it('should refuse another expiry when the expiry was changed elsewhere', async () => {
        // Arrange
        iamMock.on(GetAccountPasswordPolicyCommand).resolves({
          PasswordPolicy: {
            MinimumPasswordLength: 8,
            ExpirePasswords: true,
            MaxPasswordAge: 30,
            HardExpiry: true,
          },
        });
        const loaded = { ...CUSTOM_POLICY, maxPasswordAge: 90, hardExpiry: true };

        // Act
        const response = await callRoute(routes(), '/password-policy', 'PUT', {
          ...loaded,
          hardExpiry: false,
          loaded,
        });

        // Assert
        expect(response.status).toBe(409);
        expect(iamMock.commandCalls(UpdateAccountPasswordPolicyCommand)).toHaveLength(0);
      });

      it('should refuse a save over a policy that was made or removed meanwhile', async () => {
        // Arrange
        iamMock.on(GetAccountPasswordPolicyCommand).resolvesOnce({
          PasswordPolicy: { MinimumPasswordLength: 16 },
        });
        iamMock.on(UpdateAccountPasswordPolicyCommand).resolves({});
        const save = (loaded: unknown) =>
          callRoute(routes(), '/password-policy', 'PUT', { ...CUSTOM_POLICY, loaded });

        // Act
        const made = await save(null);
        iamMock.on(GetAccountPasswordPolicyCommand).rejects(iamError('NoSuchEntityException', 404));
        const removed = await save({ ...CUSTOM_POLICY, minimumPasswordLength: 8 });

        // Assert
        expect([made.status, removed.status]).toEqual([409, 409]);
        expect(iamMock.commandCalls(UpdateAccountPasswordPolicyCommand)).toHaveLength(0);
      });
    });

    it('should leave out the expiry and reuse settings when they are turned off', async () => {
      iamMock.on(UpdateAccountPasswordPolicyCommand).resolves({});

      await callRoute(routes(), '/password-policy', 'PUT', {
        ...CUSTOM_POLICY,
        maxPasswordAge: null,
        passwordReusePrevention: null,
      });

      const input = iamMock.commandCalls(UpdateAccountPasswordPolicyCommand)[0]?.args[0].input;
      expect(input?.MaxPasswordAge).toBeUndefined();
      expect(input?.HardExpiry).toBeUndefined();
      expect(input?.PasswordReusePrevention).toBeUndefined();
    });

    it.each([
      ['a length under 6', { minimumPasswordLength: 5 }],
      ['an expiry over 1095 days', { maxPasswordAge: 1096 }],
      ['more than 24 remembered passwords', { passwordReusePrevention: 25 }],
    ])('should refuse %s', async (_label, change) => {
      const response = await callRoute(routes(), '/password-policy', 'PUT', {
        ...CUSTOM_POLICY,
        ...change,
      });

      expect(response.status).toBe(400);
      expect(iamMock.commandCalls(UpdateAccountPasswordPolicyCommand)).toHaveLength(0);
    });

    it('should treat going back to the default as done when there is no policy', async () => {
      iamMock
        .on(DeleteAccountPasswordPolicyCommand)
        .rejects(iamError('NoSuchEntityException', 404));

      const response = await callRoute(routes(), '/password-policy', 'DELETE');

      expect(response.status).toBe(204);
    });
  });

  describe('STS settings', () => {
    it.each([
      [1, 'v1Token'],
      [2, 'v2Token'],
    ])('should read token version %i from the account summary', async (version, expected) => {
      iamMock
        .on(GetAccountSummaryCommand)
        .resolves({ SummaryMap: { GlobalEndpointTokenVersion: version } });

      const response = await callRoute(routes(), '/sts-settings');

      expect(response.body).toEqual({ stsSettings: { globalEndpointTokenVersion: expected } });
    });

    it('should set the global endpoint token version', async () => {
      iamMock.on(SetSecurityTokenServicePreferencesCommand).resolves({});

      const response = await callRoute(routes(), '/sts-settings', 'PUT', {
        globalEndpointTokenVersion: 'v2Token',
      });

      expect(response.status).toBe(204);
      expect(
        iamMock.commandCalls(SetSecurityTokenServicePreferencesCommand)[0]?.args[0].input,
      ).toEqual({ GlobalEndpointTokenVersion: 'v2Token' });
    });
  });
});
