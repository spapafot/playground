import {
  type CognitoIdentityProviderClient,
  DescribeUserPoolClientCommand,
  DescribeUserPoolCommand,
  type GetUserPoolMfaConfigResponse,
  GetUserPoolMfaConfigCommand,
  SetUserPoolMfaConfigCommand,
  type SetUserPoolMfaConfigCommandInput,
  UpdateUserPoolClientCommand,
  type UpdateUserPoolClientCommandInput,
  UpdateUserPoolCommand,
  type UpdateUserPoolCommandInput,
  type UserPoolClientType,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';

/**
 * UpdateUserPool, UpdateUserPoolClient and SetUserPoolMfaConfig reset every setting the
 * request leaves out to its default, in AWS and in the emulator (probed: a rename alone reset
 * the password policy; an MFA change without WebAuthnConfiguration dropped the passkey
 * settings). So each console section saves through these helpers, which send the current
 * configuration back with only the section's fields changed.
 *
 * Changes are shallow per top-level member, except Policies and AdminCreateUserConfig, whose
 * parts belong to different pages (password policy and sign-in policy; self-registration and
 * the invitation message). An explicit `undefined` clears a member, which resets it to the
 * default (for example DeviceConfiguration: undefined is "Don't remember").
 *
 * MFA is saved with updateMfaConfig, never through UpdateUserPool: there MfaConfiguration ON or
 * OPTIONAL needs an SMS configuration even for authenticator-app MFA, and leaving it out turns
 * MFA off. updateUserPool therefore leaves it out and restores the MFA settings afterwards.
 *
 * Two edits saved at the same moment can still overwrite each other: the API has no version
 * check, and a local console accepts that.
 */
export type UserPoolChanges = Omit<
  Partial<UpdateUserPoolCommandInput>,
  'UserPoolId' | 'MfaConfiguration'
>;
export type UserPoolClientChanges = Omit<
  Partial<UpdateUserPoolClientCommandInput>,
  'UserPoolId' | 'ClientId'
>;
export type MfaConfigChanges = Omit<Partial<SetUserPoolMfaConfigCommandInput>, 'UserPoolId'>;

/**
 * An UpdateUserPool request that changes nothing apart from MFA, built from DescribeUserPool.
 * MfaConfiguration is left out (see above); updateUserPool restores it.
 */
export function toUpdateUserPoolInput(pool: UserPoolType): UpdateUserPoolCommandInput {
  const adminCreateUserConfig = pool.AdminCreateUserConfig;
  return {
    UserPoolId: pool.Id,
    PoolName: pool.Name,
    Policies: pool.Policies,
    DeletionProtection: pool.DeletionProtection,
    LambdaConfig: pool.LambdaConfig,
    AutoVerifiedAttributes: pool.AutoVerifiedAttributes,
    // The legacy EmailVerificationMessage, EmailVerificationSubject and SmsVerificationMessage
    // duplicate the template; sending both can conflict, so only the template goes back
    VerificationMessageTemplate: pool.VerificationMessageTemplate,
    SmsAuthenticationMessage: pool.SmsAuthenticationMessage,
    UserAttributeUpdateSettings: pool.UserAttributeUpdateSettings,
    DeviceConfiguration: pool.DeviceConfiguration,
    EmailConfiguration: pool.EmailConfiguration,
    SmsConfiguration: pool.SmsConfiguration,
    UserPoolTags: pool.UserPoolTags,
    // UnusedAccountValidityDays is deprecated; AWS refuses it together with the password
    // policy's TemporaryPasswordValidityDays, which carries the same value
    AdminCreateUserConfig: adminCreateUserConfig && {
      AllowAdminCreateUserOnly: adminCreateUserConfig.AllowAdminCreateUserOnly,
      InviteMessageTemplate: adminCreateUserConfig.InviteMessageTemplate,
    },
    UserPoolAddOns: pool.UserPoolAddOns,
    AccountRecoverySetting: pool.AccountRecoverySetting,
    UserPoolTier: pool.UserPoolTier,
    KeyConfiguration: pool.KeyConfiguration,
    IssuerConfiguration: pool.IssuerConfiguration,
    AcrConfiguration: pool.AcrConfiguration,
  };
}

export function mergeUserPoolChanges(
  current: UpdateUserPoolCommandInput,
  changes: UserPoolChanges,
): UpdateUserPoolCommandInput {
  const merged: UpdateUserPoolCommandInput = { ...current, ...changes };
  if (changes.Policies) merged.Policies = { ...current.Policies, ...changes.Policies };
  if (changes.AdminCreateUserConfig) {
    merged.AdminCreateUserConfig = {
      ...current.AdminCreateUserConfig,
      ...changes.AdminCreateUserConfig,
    };
  }
  return { ...merged, UserPoolId: current.UserPoolId };
}

/** A SetUserPoolMfaConfig request that puts back the MFA settings GetUserPoolMfaConfig read. */
export function toSetMfaConfigInput(
  userPoolId: string,
  mfa: GetUserPoolMfaConfigResponse,
): SetUserPoolMfaConfigCommandInput {
  return {
    UserPoolId: userPoolId,
    MfaConfiguration: mfa.MfaConfiguration,
    SmsMfaConfiguration: mfa.SmsMfaConfiguration,
    SoftwareTokenMfaConfiguration: mfa.SoftwareTokenMfaConfiguration,
    EmailMfaConfiguration: mfa.EmailMfaConfiguration,
    WebAuthnConfiguration: mfa.WebAuthnConfiguration,
  };
}

/**
 * The SetUserPoolMfaConfig request that turns MFA back on after an UpdateUserPool. Its
 * SmsMfaConfiguration writes the SMS role and the MFA message onto the pool, so they come from
 * the update just sent, not from before it: otherwise an SMS or message edit would be undone
 * while MFA is on (probed). Without an SMS configuration after the update, SMS MFA is dropped.
 */
export function toRestoredMfaConfigInput(
  userPoolId: string,
  mfaBefore: GetUserPoolMfaConfigResponse,
  sentUpdate: UpdateUserPoolCommandInput,
): SetUserPoolMfaConfigCommandInput {
  const smsMfaConfiguration =
    mfaBefore.SmsMfaConfiguration && sentUpdate.SmsConfiguration
      ? {
          SmsConfiguration: sentUpdate.SmsConfiguration,
          SmsAuthenticationMessage: sentUpdate.SmsAuthenticationMessage,
        }
      : undefined;
  return {
    ...toSetMfaConfigInput(userPoolId, mfaBefore),
    SmsMfaConfiguration: smsMfaConfiguration,
  };
}

export async function updateUserPool(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  changes: UserPoolChanges,
): Promise<void> {
  const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  if (!UserPool) throw new Error(`DescribeUserPool returned no pool for ${userPoolId}.`);
  const mfaIsOn = UserPool.MfaConfiguration !== undefined && UserPool.MfaConfiguration !== 'OFF';
  const mfaBefore = mfaIsOn
    ? await client.send(new GetUserPoolMfaConfigCommand({ UserPoolId: userPoolId }))
    : undefined;
  const update = mergeUserPoolChanges(toUpdateUserPoolInput(UserPool), changes);
  await client.send(new UpdateUserPoolCommand(update));
  // UpdateUserPool without MfaConfiguration turned MFA off; the other MFA settings stay
  if (mfaBefore) {
    await client.send(
      new SetUserPoolMfaConfigCommand(toRestoredMfaConfigInput(userPoolId, mfaBefore, update)),
    );
  }
}

/** Saves one MFA-related section (MFA enforcement, passkeys) and keeps the rest. */
export async function updateMfaConfig(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  changes: MfaConfigChanges,
): Promise<void> {
  const current = await client.send(new GetUserPoolMfaConfigCommand({ UserPoolId: userPoolId }));
  await client.send(
    new SetUserPoolMfaConfigCommand({
      ...toSetMfaConfigInput(userPoolId, current),
      ...changes,
      UserPoolId: userPoolId,
    }),
  );
}

/** An UpdateUserPoolClient request that changes nothing, built from DescribeUserPoolClient. */
export function toUpdateUserPoolClientInput(
  appClient: UserPoolClientType,
): UpdateUserPoolClientCommandInput {
  return {
    UserPoolId: appClient.UserPoolId,
    ClientId: appClient.ClientId,
    ClientName: appClient.ClientName,
    RefreshTokenValidity: appClient.RefreshTokenValidity,
    AccessTokenValidity: appClient.AccessTokenValidity,
    IdTokenValidity: appClient.IdTokenValidity,
    TokenValidityUnits: appClient.TokenValidityUnits,
    ReadAttributes: appClient.ReadAttributes,
    WriteAttributes: appClient.WriteAttributes,
    ExplicitAuthFlows: appClient.ExplicitAuthFlows,
    SupportedIdentityProviders: appClient.SupportedIdentityProviders,
    CallbackURLs: appClient.CallbackURLs,
    LogoutURLs: appClient.LogoutURLs,
    DefaultRedirectURI: appClient.DefaultRedirectURI,
    AllowedOAuthFlows: appClient.AllowedOAuthFlows,
    AllowedOAuthScopes: appClient.AllowedOAuthScopes,
    AllowedOAuthFlowsUserPoolClient: appClient.AllowedOAuthFlowsUserPoolClient,
    AnalyticsConfiguration: appClient.AnalyticsConfiguration,
    PreventUserExistenceErrors: appClient.PreventUserExistenceErrors,
    EnableTokenRevocation: appClient.EnableTokenRevocation,
    EnablePropagateAdditionalUserContextData: appClient.EnablePropagateAdditionalUserContextData,
    AuthSessionValidity: appClient.AuthSessionValidity,
    RefreshTokenRotation: appClient.RefreshTokenRotation,
  };
}

export async function updateUserPoolClient(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  clientId: string,
  changes: UserPoolClientChanges,
): Promise<UserPoolClientType> {
  const { UserPoolClient } = await client.send(
    new DescribeUserPoolClientCommand({ UserPoolId: userPoolId, ClientId: clientId }),
  );
  if (!UserPoolClient) throw new Error(`DescribeUserPoolClient returned no client ${clientId}.`);
  const input: UpdateUserPoolClientCommandInput = {
    ...toUpdateUserPoolClientInput(UserPoolClient),
    ...changes,
    UserPoolId: userPoolId,
    ClientId: clientId,
  };
  const output = await client.send(new UpdateUserPoolClientCommand(input));
  if (!output.UserPoolClient) throw new Error(`UpdateUserPoolClient returned no client.`);
  return output.UserPoolClient;
}
