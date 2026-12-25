import {
  CreateAccountAliasCommand,
  DeleteAccountAliasCommand,
  DeleteAccountPasswordPolicyCommand,
  GetAccountPasswordPolicyCommand,
  GetAccountSummaryCommand,
  ListAccountAliasesCommand,
  SetSecurityTokenServicePreferencesCommand,
  UpdateAccountPasswordPolicyCommand,
  type PasswordPolicy as SdkPasswordPolicy,
} from '@aws-sdk/client-iam';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { assertNotChangedByBoth, mergeEdit } from '../../shared/merge-edit.js';
import { isNoSuchEntity } from '../iam-common.js';
import type { IamContext } from '../iam-context.js';

/** The minimum IAM applies when an account has no password policy of its own. */
const SDK_MINIMUM_PASSWORD_LENGTH = 6;
const GLOBAL_ENDPOINT_V2_TOKEN = 2;
const SUBJECT = 'The password policy';
/** Only passwords that expire can need an administrator after that. */
const EXPIRY_FIELDS = ['maxPasswordAge', 'hardExpiry'] as const;

export interface PasswordPolicy {
  minimumPasswordLength: number;
  requireUppercaseCharacters: boolean;
  requireLowercaseCharacters: boolean;
  requireNumbers: boolean;
  requireSymbols: boolean;
  /** Days until a password expires; null when passwords never expire. */
  maxPasswordAge: number | null;
  /** An expired password can only be reset by an administrator. */
  hardExpiry: boolean;
  allowUsersToChangePassword: boolean;
  /** How many earlier passwords a user cannot reuse; null when reuse is allowed. */
  passwordReusePrevention: number | null;
}

/** v1Token: valid only in the Regions enabled by default. v2Token: valid in every Region. */
export type GlobalEndpointTokenVersion = 'v1Token' | 'v2Token';

export interface StsSettings {
  globalEndpointTokenVersion: GlobalEndpointTokenVersion;
}

function toPasswordPolicy(policy: SdkPasswordPolicy): PasswordPolicy {
  return {
    minimumPasswordLength: policy.MinimumPasswordLength ?? SDK_MINIMUM_PASSWORD_LENGTH,
    requireUppercaseCharacters: policy.RequireUppercaseCharacters ?? false,
    requireLowercaseCharacters: policy.RequireLowercaseCharacters ?? false,
    requireNumbers: policy.RequireNumbers ?? false,
    requireSymbols: policy.RequireSymbols ?? false,
    maxPasswordAge: policy.ExpirePasswords ? (policy.MaxPasswordAge ?? null) : null,
    hardExpiry: policy.HardExpiry ?? false,
    allowUsersToChangePassword: policy.AllowUsersToChangePassword ?? false,
    passwordReusePrevention: policy.PasswordReusePrevention ?? null,
  };
}

/** An account has at most one alias. */
export async function getAccountAlias(context: IamContext): Promise<string | null> {
  const response = await context.iam().send(new ListAccountAliasesCommand({}));
  return response.AccountAliases?.[0] ?? null;
}

/** CreateAccountAlias replaces the alias the account had, as the console's Edit does. */
export async function setAccountAlias(context: IamContext, alias: string): Promise<void> {
  await context.iam().send(new CreateAccountAliasCommand({ AccountAlias: alias }));
}

export async function deleteAccountAlias(context: IamContext): Promise<void> {
  const alias = await getAccountAlias(context);
  if (alias === null) return;
  await context.iam().send(new DeleteAccountAliasCommand({ AccountAlias: alias }));
}

/** Null while the account uses the IAM default password policy. */
export async function getPasswordPolicy(
  context: Pick<IamContext, 'iam'>,
): Promise<PasswordPolicy | null> {
  try {
    const response = await context.iam().send(new GetAccountPasswordPolicyCommand({}));
    return response.PasswordPolicy ? toPasswordPolicy(response.PasswordPolicy) : null;
  } catch (error) {
    if (isNoSuchEntity(error)) return null;
    throw error;
  }
}

/** What the user changed since `loaded` on top of the policy as it is now. */
async function mergePasswordPolicy(
  context: IamContext,
  edited: PasswordPolicy,
  loaded: PasswordPolicy | null | undefined,
): Promise<PasswordPolicy> {
  if (loaded === undefined) return edited;
  const current = await getPasswordPolicy(context);
  if (loaded && current) {
    assertNotChangedByBoth(SUBJECT, { current, edited, loaded }, [EXPIRY_FIELDS]);
    return mergeEdit(current, edited, loaded, { groups: [EXPIRY_FIELDS] });
  }
  // From or to the IAM default there is no single setting to compare
  assertLoadedState(SUBJECT, loaded, current);
  return edited;
}

/**
 * UpdateAccountPasswordPolicy resets every setting it is not given, so all are sent. `loaded` is
 * the policy that the page was opened with, null for the IAM default.
 */
export async function updatePasswordPolicy(
  context: IamContext,
  edited: PasswordPolicy,
  loaded?: PasswordPolicy | null,
): Promise<void> {
  const policy = await mergePasswordPolicy(context, edited, loaded);
  await context.iam().send(
    new UpdateAccountPasswordPolicyCommand({
      MinimumPasswordLength: policy.minimumPasswordLength,
      RequireUppercaseCharacters: policy.requireUppercaseCharacters,
      RequireLowercaseCharacters: policy.requireLowercaseCharacters,
      RequireNumbers: policy.requireNumbers,
      RequireSymbols: policy.requireSymbols,
      MaxPasswordAge: policy.maxPasswordAge ?? undefined,
      HardExpiry: policy.maxPasswordAge === null ? undefined : policy.hardExpiry,
      AllowUsersToChangePassword: policy.allowUsersToChangePassword,
      PasswordReusePrevention: policy.passwordReusePrevention ?? undefined,
    }),
  );
}

/** Goes back to the IAM default; an account already on the default is left as it is. */
export async function deletePasswordPolicy(context: IamContext): Promise<void> {
  try {
    await context.iam().send(new DeleteAccountPasswordPolicyCommand({}));
  } catch (error) {
    if (!isNoSuchEntity(error)) throw error;
  }
}

/** IAM has no getter for the STS preferences; the account summary reports the token version. */
export async function getStsSettings(context: IamContext): Promise<StsSettings> {
  const response = await context.iam().send(new GetAccountSummaryCommand({}));
  const version = response.SummaryMap?.GlobalEndpointTokenVersion;
  return {
    globalEndpointTokenVersion: version === GLOBAL_ENDPOINT_V2_TOKEN ? 'v2Token' : 'v1Token',
  };
}

export async function setStsSettings(context: IamContext, settings: StsSettings): Promise<void> {
  await context.iam().send(
    new SetSecurityTokenServicePreferencesCommand({
      GlobalEndpointTokenVersion: settings.globalEndpointTokenVersion,
    }),
  );
}
