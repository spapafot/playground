import { isSameValue } from '../../../utils/changed-fields';
import type {
  HarnessHook,
  HarnessHookEvent,
  HarnessHookTarget,
  HookDecision,
} from './harness-types';

export type HookTargetType = HarnessHookTarget['type'];

export const HOOK_EVENT_LABELS: Record<HarnessHookEvent, string> = {
  BEFORE_INVOCATION: 'Before an invocation',
  AFTER_INVOCATION: 'After an invocation',
  BEFORE_TOOL_CALL: 'Before a tool call',
  AFTER_TOOL_CALL: 'After a tool call',
};

export const HOOK_TARGET_LABELS: Record<HookTargetType, string> = {
  LAMBDA: 'Lambda function',
  SNS: 'SNS topic',
  EVENT_BRIDGE: 'EventBridge event bus',
};

export const FAILURE_MODE_LABELS: Record<HookDecision, string> = {
  deny: 'Deny the step',
  allow: 'Allow the step',
};

export const MAX_HOOKS = 20;
export const HOOK_NAME_CONSTRAINT =
  'Up to 64 characters. Use letters, numbers, hyphens (-) and underscores (_).';

const NAME_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const MAX_TIMEOUT_SECONDS = 900;
/** What the service uses when a hook names none. */
const DEFAULT_TIMEOUT_SECONDS = 60;
const DEFAULT_FAILURE_MODE: HookDecision = 'deny';

const ARN_PATTERNS: Record<HookTargetType, RegExp> = {
  LAMBDA: /^arn:aws[^:]*:lambda:[a-z0-9-]+:[0-9]{12}:function:.+$/,
  SNS: /^arn:aws[^:]*:sns:[a-z0-9-]+:[0-9]{12}:.+$/,
  EVENT_BRIDGE: /^arn:aws[^:]*:events:[a-z0-9-]+:[0-9]{12}:event-bus\/.+$/,
};

const ARN_ERRORS: Record<HookTargetType, string> = {
  LAMBDA: 'Choose a function or enter its ARN.',
  SNS: 'Choose a topic or enter its ARN.',
  EVENT_BRIDGE: 'Choose an event bus or enter its ARN.',
};

export interface HookValues {
  name: string;
  event: HarnessHookEvent;
  targetType: HookTargetType;
  arn: string;
  /** In seconds, for a Lambda function. */
  timeout: string;
  /** For a Lambda function. */
  failureMode: HookDecision;
}

export type HookErrors = Partial<Record<'name' | 'arn' | 'timeout', string>>;

export const NEW_HOOK: HookValues = {
  name: '',
  event: 'BEFORE_INVOCATION',
  targetType: 'LAMBDA',
  arn: '',
  timeout: String(DEFAULT_TIMEOUT_SECONDS),
  failureMode: DEFAULT_FAILURE_MODE,
};

export function hookValues({ name, event, target }: HarnessHook): HookValues {
  const values = { ...NEW_HOOK, name, event, targetType: target.type, arn: target.arn };
  if (target.type !== 'LAMBDA') return values;
  return {
    ...values,
    timeout: String(target.timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS),
    failureMode: target.failureMode ?? DEFAULT_FAILURE_MODE,
  };
}

export function toHook(values: HookValues): HarnessHook {
  const { name, event, targetType, arn, timeout, failureMode } = values;
  return {
    name,
    event,
    target:
      targetType === 'LAMBDA'
        ? { type: targetType, arn, timeoutSeconds: Number(timeout), failureMode }
        : { type: targetType, arn },
  };
}

function nameError({ name }: HookValues, hooks: readonly HookValues[]): string | undefined {
  if (!name) return 'Enter a hook name.';
  if (!NAME_PATTERN.test(name)) return HOOK_NAME_CONSTRAINT;
  const hasOwnName = hooks.filter((hook) => hook.name === name).length === 1;
  return hasOwnName ? undefined : 'Another hook has this name.';
}

function timeoutError({ targetType, timeout }: HookValues): string | undefined {
  if (targetType !== 'LAMBDA') return undefined;
  const seconds = WHOLE_NUMBER_PATTERN.test(timeout) ? Number(timeout) : 0;
  return seconds >= 1 && seconds <= MAX_TIMEOUT_SECONDS
    ? undefined
    : 'Enter a whole number from 1 to 900.';
}

/** One entry per hook, or undefined without an error. A hook that is `stored` has none. */
export function validateHooks(
  hooks: readonly HookValues[],
  stored: readonly HookValues[] = [],
): HookErrors[] | undefined {
  const errors = hooks.map((hook) => {
    if (stored.some((other) => isSameValue(other, hook))) return {};
    return {
      name: nameError(hook, hooks),
      arn: ARN_PATTERNS[hook.targetType].test(hook.arn) ? undefined : ARN_ERRORS[hook.targetType],
      timeout: timeoutError(hook),
    };
  });
  return errors.some((entry) => Object.values(entry).some(Boolean)) ? errors : undefined;
}

/** "guard: Before an invocation, Lambda function <ARN>, 60 seconds, Deny the step" */
export function describeHook({ name, event, target }: HarnessHook): string {
  const parts = [HOOK_EVENT_LABELS[event], `${HOOK_TARGET_LABELS[target.type]} ${target.arn}`];
  if (target.type === 'LAMBDA') {
    if (target.timeoutSeconds) parts.push(`${target.timeoutSeconds} seconds`);
    if (target.failureMode) parts.push(FAILURE_MODE_LABELS[target.failureMode]);
  }
  return `${name}: ${parts.join(', ')}`;
}
