import {
  DeleteAccountSettingCommand,
  ListAccountSettingsCommand,
  PutAccountSettingCommand,
  type SettingName,
} from '@aws-sdk/client-ecs';
import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import type { EcsContext } from '../ecs-context.js';

export interface AccountSetting {
  name: string;
  value: string;
  /** The account root for a default, the caller for a value it set itself. */
  principalArn: string | null;
  type: string | null;
}

export interface AccountSettingsView {
  /** The identity the settings apply to, as the emulator's credentials report it. */
  principalArn: string | null;
  settings: AccountSetting[];
}

export interface AccountSettingChange {
  name: SettingName;
  value: string;
}

/** The caller's ARN; the page still loads without it. */
async function getCallerArn(context: EcsContext): Promise<string | null> {
  try {
    const identity = await context.sts().send(new GetCallerIdentityCommand({}));
    return identity.Arn ?? null;
  } catch {
    return null;
  }
}

/** The effective value of every setting for the caller, over all pages (the emulator pages at 10). */
async function listEffectiveSettings(context: EcsContext): Promise<AccountSetting[]> {
  const settings: AccountSetting[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .ecs()
      .send(new ListAccountSettingsCommand({ effectiveSettings: true, nextToken }));
    settings.push(
      ...(response.settings ?? []).map((setting) => ({
        name: setting.name ?? '',
        value: setting.value ?? '',
        principalArn: setting.principalArn ?? null,
        type: setting.type ?? null,
      })),
    );
    nextToken = response.nextToken;
  } while (nextToken);
  return settings;
}

export async function getAccountSettings(context: EcsContext): Promise<AccountSettingsView> {
  const [principalArn, settings] = await Promise.all([
    getCallerArn(context),
    listEffectiveSettings(context),
  ]);
  return { principalArn, settings };
}

/** One PutAccountSetting per change, in order, for the caller. */
export async function updateAccountSettings(
  context: EcsContext,
  changes: AccountSettingChange[],
): Promise<void> {
  for (const { name, value } of changes) {
    await context.ecs().send(new PutAccountSettingCommand({ name, value }));
  }
}

/** Removes the caller's own value, so the account default applies again. */
export async function resetAccountSetting(context: EcsContext, name: SettingName): Promise<void> {
  await context.ecs().send(new DeleteAccountSettingCommand({ name }));
}
