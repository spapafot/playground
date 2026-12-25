import {
  type CognitoIdentityProviderClient,
  DescribeUserPoolCommand,
  type LambdaConfigType,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import { type LambdaClient, RemovePermissionCommand } from '@aws-sdk/client-lambda';
import { grantInvokePermission, lambdaStatementId } from '../../shared/lambda-permission.js';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { type OnFailure, withRollback } from '../../shared/with-rollback.js';
import type { CognitoContext } from '../cognito-context.js';
import { type LambdaTrigger, toLambdaTriggers } from '../user-pool-mappers.js';
import { updateUserPool } from '../user-pool-update.js';
import { ProvidersRequestError } from './providers-errors.js';

const HTTP_NOT_FOUND = 404;

/**
 * The triggers by their LambdaConfig member. PreTokenGeneration stands for the pair
 * PreTokenGeneration / PreTokenGenerationConfig.
 */
export const LAMBDA_TRIGGERS = [
  'PreSignUp',
  'PostConfirmation',
  'PreAuthentication',
  'PostAuthentication',
  'PreTokenGeneration',
  'CustomMessage',
  'CustomEmailSender',
  'CustomSMSSender',
  'DefineAuthChallenge',
  'CreateAuthChallenge',
  'VerifyAuthChallengeResponse',
  'UserMigration',
  'InboundFederation',
] as const;
export type LambdaTriggerName = (typeof LAMBDA_TRIGGERS)[number];

export const TRIGGER_EVENT_VERSIONS = ['V1_0', 'V2_0', 'V3_0'] as const;
export type TriggerEventVersion = (typeof TRIGGER_EVENT_VERSIONS)[number];

const TOKEN_TRIGGER = 'PreTokenGeneration';
const TOKEN_TRIGGER_CONFIG = 'PreTokenGenerationConfig';
/** Cognito encrypts what it hands to these with the pool's one KMS key for them. */
const CUSTOM_SENDERS: ReadonlySet<LambdaTriggerName> = new Set([
  'CustomEmailSender',
  'CustomSMSSender',
]);
/** The triggers whose member also holds a version, of which there is one so far. */
const SINGLE_VERSION_TRIGGERS: ReadonlySet<LambdaTriggerName> = new Set([
  ...CUSTOM_SENDERS,
  'InboundFederation',
]);
const SINGLE_VERSION = 'V1_0';
const COGNITO_SERVICE_PRINCIPAL = 'cognito-idp.amazonaws.com';

export interface LambdaTriggerAttachment {
  lambdaArn: string;
  /** Required for PreTokenGeneration, refused for the other triggers. */
  lambdaVersion?: TriggerEventVersion;
  /** Required for the custom senders, which share it, and refused for the other triggers. */
  kmsKeyArn?: string;
}

/** What the form was opened with, as the pool detail lists it. */
export interface LoadedTrigger {
  loaded?: LambdaTrigger[];
  loadedKmsKeyArn?: string | null;
}

function membersOf(trigger: LambdaTriggerName): string[] {
  return trigger === TOKEN_TRIGGER ? [TOKEN_TRIGGER, TOKEN_TRIGGER_CONFIG] : [trigger];
}

export function hasLambdaTrigger(config: LambdaConfigType, trigger: LambdaTriggerName): boolean {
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
  trigger: LambdaTriggerName,
  attachment: LambdaTriggerAttachment,
): LambdaConfigType {
  if (SINGLE_VERSION_TRIGGERS.has(trigger)) {
    return {
      ...config,
      [trigger]: { LambdaArn: attachment.lambdaArn, LambdaVersion: SINGLE_VERSION },
      ...(attachment.kmsKeyArn ? { KMSKeyID: attachment.kmsKeyArn } : {}),
    };
  }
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
  trigger: LambdaTriggerName,
): LambdaConfigType {
  const removed = membersOf(trigger);
  return Object.fromEntries(
    Object.entries(config).filter(([member]) => !removed.includes(member)),
  ) as LambdaConfigType;
}

function checkAttachment(trigger: LambdaTriggerName, attachment: LambdaTriggerAttachment): void {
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
  if (CUSTOM_SENDERS.has(trigger) !== Boolean(attachment.kmsKeyArn)) {
    throw new ProvidersRequestError(
      'VALIDATION_ERROR',
      attachment.kmsKeyArn
        ? `kmsKeyArn: The ${trigger} trigger uses no KMS key.`
        : `kmsKeyArn: The ${trigger} trigger needs a KMS key.`,
    );
  }
}

function rowsOf(config: LambdaConfigType, trigger: LambdaTriggerName): LambdaTrigger[] {
  const members = membersOf(trigger);
  return toLambdaTriggers(config).filter((row) => members.includes(row.trigger));
}

/** The function and its event version belong together, and a custom sender also needs the key. */
function assertLoadedTrigger(
  config: LambdaConfigType,
  trigger: LambdaTriggerName,
  { loaded, loadedKmsKeyArn }: LoadedTrigger,
): void {
  const subject = `The ${trigger} trigger`;
  assertLoadedState(subject, loaded, rowsOf(config, trigger));
  if (CUSTOM_SENDERS.has(trigger)) {
    assertLoadedState(subject, loadedKmsKeyArn, config.KMSKeyID ?? null);
  }
}

/**
 * Lets the user pool invoke the function, as the console does. Without the permission every
 * operation that fires the trigger fails, such as each sign-up.
 */
async function allowInvocation(
  lambda: LambdaClient,
  userPool: UserPoolType,
  functionArn: string,
  onFailure: OnFailure,
): Promise<void> {
  const statementId = lambdaStatementId(`playground-cognito-${userPool.Id}`);
  const wasAdded = await grantInvokePermission(lambda, {
    functionArn,
    principal: COGNITO_SERVICE_PRINCIPAL,
    sourceArn: userPool.Arn ?? '',
    statementId,
  });
  if (!wasAdded) return;
  onFailure(() =>
    lambda.send(
      new RemovePermissionCommand({ FunctionName: functionArn, StatementId: statementId }),
    ),
  );
}

/**
 * Adds or replaces one trigger. UpdateUserPool replaces LambdaConfig as a whole, so the new map
 * is the current one with this trigger changed, saved through updateUserPool to keep the rest.
 */
export async function setLambdaTrigger(
  context: Pick<CognitoContext, 'cognito' | 'lambda'>,
  userPoolId: string,
  trigger: LambdaTriggerName,
  attachment: LambdaTriggerAttachment,
  loaded: LoadedTrigger = {},
): Promise<void> {
  checkAttachment(trigger, attachment);
  const cognito = context.cognito();
  const { UserPool } = await cognito.send(new DescribeUserPoolCommand({ UserPoolId: userPoolId }));
  if (!UserPool) throw new Error(`DescribeUserPool returned no pool for ${userPoolId}.`);
  const currentConfig = UserPool.LambdaConfig ?? {};
  assertLoadedTrigger(currentConfig, trigger, loaded);
  // A function that stays can be of another account, where only its owner adds permissions
  const isNewFunction = !rowsOf(currentConfig, trigger).some(
    (row) => row.lambdaArn === attachment.lambdaArn,
  );

  await withRollback(async (onFailure) => {
    if (isNewFunction) {
      await allowInvocation(context.lambda(), UserPool, attachment.lambdaArn, onFailure);
    }
    await updateUserPool(cognito, userPoolId, ({ LambdaConfig = {} }) => {
      assertLoadedTrigger(LambdaConfig, trigger, loaded);
      return { LambdaConfig: withLambdaTrigger(LambdaConfig, trigger, attachment) };
    });
  });
}

export async function removeLambdaTrigger(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  trigger: LambdaTriggerName,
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
