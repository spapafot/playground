import type {
  CognitoIdentityProviderClient,
  LambdaConfigType,
} from '@aws-sdk/client-cognito-identity-provider';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { type LambdaTrigger, toLambdaTriggers } from '../user-pool-mappers.js';
import { updateUserPool } from '../user-pool-update.js';
import { ProvidersRequestError } from './providers-errors.js';

const HTTP_NOT_FOUND = 404;

/**
 * The triggers the Add and Edit pages offer, by their LambdaConfig member. PreTokenGeneration
 * stands for the pair PreTokenGeneration / PreTokenGenerationConfig. The custom email and SMS
 * senders are left out: they need a KMS key.
 */
export const EDITABLE_TRIGGERS = [
  'PreSignUp',
  'PostConfirmation',
  'PreAuthentication',
  'PostAuthentication',
  'PreTokenGeneration',
  'CustomMessage',
  'DefineAuthChallenge',
  'CreateAuthChallenge',
  'VerifyAuthChallengeResponse',
  'UserMigration',
] as const;
export type EditableTrigger = (typeof EDITABLE_TRIGGERS)[number];

/** A pool configured elsewhere can hold the custom senders, which the table can still remove. */
export const REMOVABLE_TRIGGERS = [
  ...EDITABLE_TRIGGERS,
  'CustomEmailSender',
  'CustomSMSSender',
] as const;
export type RemovableTrigger = (typeof REMOVABLE_TRIGGERS)[number];

export const TRIGGER_EVENT_VERSIONS = ['V1_0', 'V2_0', 'V3_0'] as const;
export type TriggerEventVersion = (typeof TRIGGER_EVENT_VERSIONS)[number];

const TOKEN_TRIGGER = 'PreTokenGeneration';
const TOKEN_TRIGGER_CONFIG = 'PreTokenGenerationConfig';

export interface LambdaTriggerAttachment {
  lambdaArn: string;
  /** Required for PreTokenGeneration, refused for the other triggers. */
  lambdaVersion?: TriggerEventVersion;
}

function membersOf(trigger: RemovableTrigger): string[] {
  return trigger === TOKEN_TRIGGER ? [TOKEN_TRIGGER, TOKEN_TRIGGER_CONFIG] : [trigger];
}

export function hasLambdaTrigger(config: LambdaConfigType, trigger: RemovableTrigger): boolean {
  const members = new Map<string, unknown>(Object.entries(config));
  return membersOf(trigger).some((member) => members.get(member) !== undefined);
}

/**
 * LambdaConfig with one trigger set. The emulator stores PreTokenGeneration and
 * PreTokenGenerationConfig separately and mirrors neither, so both get the function, as AWS
 * requires them to match.
 */
export function withLambdaTrigger(
  config: LambdaConfigType,
  trigger: EditableTrigger,
  attachment: LambdaTriggerAttachment,
): LambdaConfigType {
  if (trigger !== TOKEN_TRIGGER) return { ...config, [trigger]: attachment.lambdaArn };
  return {
    ...config,
    PreTokenGeneration: attachment.lambdaArn,
    PreTokenGenerationConfig: {
      LambdaArn: attachment.lambdaArn,
      LambdaVersion: attachment.lambdaVersion,
    },
  };
}

/** LambdaConfig without one trigger; KMSKeyID and every other trigger stay. */
export function withoutLambdaTrigger(
  config: LambdaConfigType,
  trigger: RemovableTrigger,
): LambdaConfigType {
  const removed = membersOf(trigger);
  return Object.fromEntries(
    Object.entries(config).filter(([member]) => !removed.includes(member)),
  ) as LambdaConfigType;
}

function checkVersion(trigger: EditableTrigger, attachment: LambdaTriggerAttachment): void {
  if (trigger === TOKEN_TRIGGER && !attachment.lambdaVersion) {
    throw new ProvidersRequestError(
      'VALIDATION_ERROR',
      'lambdaVersion: The pre token generation trigger needs a trigger event version.',
    );
  }
  if (trigger !== TOKEN_TRIGGER && attachment.lambdaVersion) {
    throw new ProvidersRequestError(
      'VALIDATION_ERROR',
      `lambdaVersion: The ${trigger} trigger has no trigger event version.`,
    );
  }
}

/**
 * Adds or replaces one trigger. UpdateUserPool replaces LambdaConfig as a whole, so the new map
 * is the current one with this trigger changed, saved through updateUserPool to keep the rest.
 * `loaded` is what the form was opened with, as the pool detail lists it: the function and its
 * event version belong together.
 */
export async function setLambdaTrigger(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  trigger: EditableTrigger,
  attachment: LambdaTriggerAttachment,
  loaded?: LambdaTrigger[],
): Promise<void> {
  checkVersion(trigger, attachment);
  await updateUserPool(client, userPoolId, ({ LambdaConfig = {} }) => {
    const members = membersOf(trigger);
    const current = toLambdaTriggers(LambdaConfig).filter((row) => members.includes(row.trigger));
    assertLoadedState(`The ${trigger} trigger`, loaded, current);
    return { LambdaConfig: withLambdaTrigger(LambdaConfig, trigger, attachment) };
  });
}

export async function removeLambdaTrigger(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  trigger: RemovableTrigger,
): Promise<void> {
  await updateUserPool(client, userPoolId, ({ LambdaConfig = {} }) => {
    if (!hasLambdaTrigger(LambdaConfig, trigger)) {
      throw new ProvidersRequestError(
        'ResourceNotFoundException',
        `The user pool ${userPoolId} has no ${trigger} trigger.`,
        HTTP_NOT_FOUND,
      );
    }
    return { LambdaConfig: withoutLambdaTrigger(LambdaConfig, trigger) };
  });
}
