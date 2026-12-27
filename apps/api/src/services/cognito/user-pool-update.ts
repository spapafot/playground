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
import { withReportedRollback } from '../shared/reported-rollback.js';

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
 * MFA off. updateUserPool therefore sends it only for a pool with an SMS configuration. For the
 * others it leaves it out and restores the MFA settings afterwards.
 *
 * A section that edits part of a member, such as one ACR level, passes a function, which gets the
 * settings of that fresh read. So a save changes only what the user changed.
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

/** The changes themselves, or how to work them out from the current settings. */
export type ChangesTo<Current, Changes> = Changes | ((current: Current) => Changes);

function changesFor<Current, Changes extends object>(
  changes: ChangesTo<Current, Changes>,
  current: Current,
): Changes {
  return typeof changes === 'function' ? changes(current) : changes;
}

const MFA_LEFTOVER_TEXT =
  'Multi-factor authentication of this user pool may be off now. Check it on the Sign-in page.';

/**
 * An UpdateUserPool request that changes nothing apart from MFA, built from DescribeUserPool.
 * MfaConfiguration is left out (see above); updateUserPool keeps or restores it. So are the tags and
 * DcrConfiguration, which stay as they are when a request leaves them out (probed), and a request
 * that carries a tag of AWS itself is refused.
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

/** Whether UpdateUserPool accepts MfaConfiguration ON or OPTIONAL in this request. */
function canKeepMfa({ SmsConfiguration }: UpdateUserPoolCommandInput): boolean {
  return Boolean(SmsConfiguration?.SnsCallerArn ?? SmsConfiguration?.EumsSms);
}

/** The newest save of each user pool that has saves under way. */
const newestSaves = new Map<string, Promise<void>>();

/**
 * Runs the saves of one user pool one after the other. A save sends back everything it read and can
 * turn MFA off for a moment, so a save that reads in that moment would keep MFA off.
 */
async function afterOtherSaves(userPoolId: string, save: () => Promise<void>): Promise<void> {
  const previous = newestSaves.get(userPoolId) ?? Promise.resolve();
  // A failed save is reported to the one who made it, and must not stop the next one
  const current = previous.then(save, save);
  newestSaves.set(userPoolId, current);
  try {
    await current;
  } finally {
    if (newestSaves.get(userPoolId) === current) newestSaves.delete(userPoolId);
  }
}

export function updateUserPool(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  changes: ChangesTo<UpdateUserPoolCommandInput, UserPoolChanges>,
): Promise<void> {
  return afterOtherSaves(userPoolId, () => saveUserPool(client, userPoolId, changes));
}

async function saveUserPool(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  changes: ChangesTo<UpdateUserPoolCommandInput, UserPoolChanges>,
): Promise<void> {
  const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  if (!UserPool) throw new Error(`DescribeUserPool returned no pool for ${userPoolId}.`);
  const before = toUpdateUserPoolInput(UserPool);
  const update = mergeUserPoolChanges(before, changesFor(changes, before));
  const mfaIsOn = UserPool.MfaConfiguration !== undefined && UserPool.MfaConfiguration !== 'OFF';
  if (!mfaIsOn) {
    await client.send(new UpdateUserPoolCommand(update));
    return;
  }
  // One request, so MFA is never off, also where Cognito would refuse to turn it on again: email
  // MFA stays on a pool whose sender was put back to Cognito elsewhere
  if (canKeepMfa(update)) {
    await client.send(
      new UpdateUserPoolCommand({ ...update, MfaConfiguration: UserPool.MfaConfiguration }),
    );
    return;
  }

  const mfaBefore = await client.send(new GetUserPoolMfaConfigCommand({ UserPoolId: userPoolId }));
  await withReportedRollback(MFA_LEFTOVER_TEXT, async (onFailure) => {
    await client.send(new UpdateUserPoolCommand(update));
    // The change can be what makes the MFA settings invalid: email MFA is refused on the Lite plan
    onFailure(async () => {
      await client.send(new UpdateUserPoolCommand(before));
      await client.send(
        new SetUserPoolMfaConfigCommand(toSetMfaConfigInput(userPoolId, mfaBefore)),
      );
    });
    // UpdateUserPool without MfaConfiguration turned MFA off; the other MFA settings stay
    await client.send(new SetUserPoolMfaConfigCommand(toSetMfaConfigInput(userPoolId, mfaBefore)));
  });
}

/**
 * Cognito refuses a request that turns MFA off and names one of its methods. A pool can store
 * methods while MFA is off (UpdateUserPool turns MFA off and keeps them), so they are left out,
 * which clears them. The SMS settings are the pool's own ones and stay.
 */
function withoutMethodsOfMfaThatIsOff(
  input: SetUserPoolMfaConfigCommandInput,
): SetUserPoolMfaConfigCommandInput {
  return {
    ...input,
    EmailMfaConfiguration: undefined,
    SoftwareTokenMfaConfiguration: undefined,
  };
}

/** Saves one MFA-related section (MFA enforcement, passkeys) and keeps the rest. */
export function updateMfaConfig(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  changes: ChangesTo<GetUserPoolMfaConfigResponse, MfaConfigChanges>,
): Promise<void> {
  return afterOtherSaves(userPoolId, () => saveMfaConfig(client, userPoolId, changes));
}

async function saveMfaConfig(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  changes: ChangesTo<GetUserPoolMfaConfigResponse, MfaConfigChanges>,
): Promise<void> {
  const current = await client.send(new GetUserPoolMfaConfigCommand({ UserPoolId: userPoolId }));
  const edited = changesFor(changes, current);
  const stored = toSetMfaConfigInput(userPoolId, current);
  const isOff = (edited.MfaConfiguration ?? stored.MfaConfiguration ?? 'OFF') === 'OFF';
  await client.send(
    new SetUserPoolMfaConfigCommand({
      ...(isOff ? withoutMethodsOfMfaThatIsOff(stored) : stored),
      ...edited,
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
  changes: ChangesTo<UserPoolClientType, UserPoolClientChanges>,
): Promise<UserPoolClientType> {
  const { UserPoolClient } = await client.send(
    new DescribeUserPoolClientCommand({ UserPoolId: userPoolId, ClientId: clientId }),
  );
  if (!UserPoolClient) throw new Error(`DescribeUserPoolClient returned no client ${clientId}.`);
  const input: UpdateUserPoolClientCommandInput = {
    ...toUpdateUserPoolClientInput(UserPoolClient),
    ...changesFor(changes, UserPoolClient),
    UserPoolId: userPoolId,
    ClientId: clientId,
  };
  const output = await client.send(new UpdateUserPoolClientCommand(input));
  if (!output.UserPoolClient) throw new Error(`UpdateUserPoolClient returned no client.`);
  return output.UserPoolClient;
}
