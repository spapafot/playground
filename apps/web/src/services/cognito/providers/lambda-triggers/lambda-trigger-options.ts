import { EMPTY_VALUE } from '../../../../config';
import type { LambdaTrigger, UserPoolTier } from '../../cognito-types';
import { type LambdaTriggerName, type TriggerEventVersion } from '../providers-types';

/** The console's trigger names (convention: they were not in the captured DOM). */
export const TRIGGER_LABELS: Record<LambdaTriggerName, string> = {
  PreSignUp: 'Pre sign-up',
  PostConfirmation: 'Post confirmation',
  PreAuthentication: 'Pre authentication',
  PostAuthentication: 'Post authentication',
  PreTokenGeneration: 'Pre token generation',
  CustomMessage: 'Custom message',
  CustomEmailSender: 'Custom email sender',
  CustomSMSSender: 'Custom SMS sender',
  DefineAuthChallenge: 'Define auth challenge',
  CreateAuthChallenge: 'Create auth challenge',
  VerifyAuthChallengeResponse: 'Verify auth challenge response',
  UserMigration: 'User migration',
  InboundFederation: 'Inbound federation',
};

export const TRIGGER_DESCRIPTIONS: Record<LambdaTriggerName, string> = {
  PreSignUp: 'Validate, change or refuse a sign-up before Cognito creates the user.',
  PostConfirmation: 'Run custom actions after a user confirms the account.',
  PreAuthentication: 'Allow or refuse a sign-in before Cognito checks the credentials.',
  PostAuthentication: 'Run custom actions after a user signs in.',
  PreTokenGeneration: 'Add, change or remove token claims before Cognito issues the tokens.',
  CustomMessage: 'Customize the verification, invitation and MFA messages Cognito sends.',
  CustomEmailSender: 'Send every email message of the user pool with your own function.',
  CustomSMSSender: 'Send every SMS message of the user pool with your own function.',
  DefineAuthChallenge: 'Decide the next challenge of a custom authentication flow.',
  CreateAuthChallenge: 'Create the challenge that a custom authentication flow presents.',
  VerifyAuthChallengeResponse: "Check the user's answer to a custom authentication challenge.",
  UserMigration: 'Import a user from another directory when they first sign in.',
  InboundFederation:
    'Change the attributes that an identity provider sends before Cognito creates or updates the user.',
};

export interface TriggerCategory {
  id: string;
  label: string;
  triggers: readonly LambdaTriggerName[];
}

/** How the Add Lambda trigger page groups the triggers (convention). */
export const TRIGGER_CATEGORIES: readonly TriggerCategory[] = [
  { id: 'sign-up', label: 'Sign-up', triggers: ['PreSignUp', 'PostConfirmation'] },
  {
    id: 'authentication',
    label: 'Authentication',
    triggers: ['PreAuthentication', 'PostAuthentication', 'PreTokenGeneration'],
  },
  {
    id: 'custom-authentication',
    label: 'Custom authentication',
    triggers: ['DefineAuthChallenge', 'CreateAuthChallenge', 'VerifyAuthChallengeResponse'],
  },
  {
    id: 'messaging',
    label: 'Messaging',
    triggers: ['CustomMessage', 'CustomEmailSender', 'CustomSMSSender'],
  },
  { id: 'federation', label: 'Federation', triggers: ['InboundFederation'] },
  { id: 'migration', label: 'Migration', triggers: ['UserMigration'] },
];

export const VERSION_LABELS: Record<TriggerEventVersion, string> = {
  V1_0: 'Basic features',
  V2_0: 'Basic features + access token customization',
  V3_0: 'Basic features + access token customization for user and machine identities',
};

export const VERSION_DESCRIPTIONS: Record<TriggerEventVersion, string> = {
  V1_0: 'Customize ID token claims and groups.',
  V2_0: 'Also customize access token claims and scopes for users.',
  V3_0: 'Also customize access tokens for machine-to-machine (client credentials) requests.',
};

export const TRIGGER_EVENT_VERSIONS: readonly TriggerEventVersion[] = ['V1_0', 'V2_0', 'V3_0'];
export const DEFAULT_TRIGGER_VERSION: TriggerEventVersion = 'V1_0';

/** The emulator refuses V2_0 and V3_0 on Lite (FeatureUnavailableInTierException). */
export function isVersionAvailable(version: TriggerEventVersion, tier: UserPoolTier): boolean {
  return version === DEFAULT_TRIGGER_VERSION || tier !== 'LITE';
}

const TOKEN_TRIGGER_MEMBERS = new Set(['PreTokenGeneration', 'PreTokenGenerationConfig']);

export function isLambdaTrigger(value: string): value is LambdaTriggerName {
  return value in TRIGGER_LABELS;
}

/** Cognito encrypts the codes and passwords that it hands to these. */
export function isCustomSender(trigger: LambdaTriggerName): boolean {
  return trigger === 'CustomEmailSender' || trigger === 'CustomSMSSender';
}

/** One row of the Lambda triggers table. */
export interface TriggerRow {
  trigger: LambdaTriggerName;
  label: string;
  lambdaArn: string;
  lambdaVersion: TriggerEventVersion | null;
}

/**
 * The pool's triggers in the console's order. PreTokenGeneration and PreTokenGenerationConfig
 * are one trigger; members Playground does not know are left out.
 */
export function toTriggerRows(triggers: LambdaTrigger[]): TriggerRow[] {
  const order = Object.keys(TRIGGER_LABELS);
  const rows = new Map<LambdaTriggerName, TriggerRow>();
  for (const { trigger: member, lambdaArn, lambdaVersion } of triggers) {
    const trigger = TOKEN_TRIGGER_MEMBERS.has(member) ? 'PreTokenGeneration' : member;
    if (!isLambdaTrigger(trigger)) continue;
    // The versioned member wins over the legacy one
    if (rows.has(trigger) && member === 'PreTokenGeneration') continue;
    rows.set(trigger, {
      trigger,
      label: TRIGGER_LABELS[trigger],
      lambdaArn,
      lambdaVersion: (lambdaVersion as TriggerEventVersion | null) ?? null,
    });
  }
  return [...rows.values()].sort(
    (first, second) => order.indexOf(first.trigger) - order.indexOf(second.trigger),
  );
}

/** The pool's stored members of one trigger, for the API to compare them with its own. */
export function membersOfTrigger(
  triggers: readonly LambdaTrigger[],
  trigger: LambdaTriggerName,
): LambdaTrigger[] {
  return triggers.filter(({ trigger: member }) =>
    trigger === 'PreTokenGeneration' ? TOKEN_TRIGGER_MEMBERS.has(member) : member === trigger,
  );
}

/** The labels describe pre token generation; other versions are shown as stored. */
export function formatTriggerVersion(row: TriggerRow): string {
  if (!row.lambdaVersion) return EMPTY_VALUE;
  if (row.trigger !== 'PreTokenGeneration') return row.lambdaVersion;
  return VERSION_LABELS[row.lambdaVersion] ?? row.lambdaVersion;
}

const FUNCTION_ARN_PATTERN = /:function:([^:]+)/;

/** "arn:aws:lambda:us-east-1:000000000000:function:my-fn[:alias]" -> "my-fn". */
export function functionNameFromArn(lambdaArn: string): string {
  return FUNCTION_ARN_PATTERN.exec(lambdaArn)?.[1] ?? lambdaArn;
}
