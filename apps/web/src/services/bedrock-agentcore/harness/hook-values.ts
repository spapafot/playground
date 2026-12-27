import { isSameValue } from '../../../utils/changed-fields';
import type {
  HarnessHook,
  HarnessHookEvent,
  HarnessHookTarget,
  HookDecision,
} from './harness-types';

/** The event of a hook that the form can add. The emulator never runs one after a tool call. */
export type NewHookEvent = Exclude<HarnessHookEvent, 'AFTER_TOOL_CALL'>;

export const NEW_HOOK_EVENT_LABELS: Record<NewHookEvent, string> = {
  BEFORE_INVOCATION: 'Before an invocation',
  AFTER_INVOCATION: 'After an invocation',
  BEFORE_TOOL_CALL: 'Before a tool call',
};

export const HOOK_EVENT_LABELS: Record<HarnessHookEvent, string> = {
  ...NEW_HOOK_EVENT_LABELS,
  AFTER_TOOL_CALL: 'After a tool call',
};

export const HOOK_TARGET_LABELS: Record<HarnessHookTarget['type'], string> = {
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

const FUNCTION_ARN_PATTERN = /^arn:aws[^:]*:lambda:[a-z0-9-]+:[0-9]{12}:function:.+$/;

export interface HookValues {
  name: string;
  event: NewHookEvent;
  functionArn: string;
  /** In seconds. */
  timeout: string;
  failureMode: HookDecision;
  /** A stored hook that the emulator never runs, which the form keeps as it is. */
  kept: HarnessHook | null;
}

export type HookErrors = Partial<Record<'name' | 'functionArn' | 'timeout', string>>;

export const NEW_HOOK: HookValues = {
  name: '',
  event: 'BEFORE_INVOCATION',
  functionArn: '',
  timeout: String(DEFAULT_TIMEOUT_SECONDS),
  failureMode: DEFAULT_FAILURE_MODE,
  kept: null,
};

export function hookValues(hook: HarnessHook): HookValues {
  const { name, event, target } = hook;
  if (target.type !== 'LAMBDA' || event === 'AFTER_TOOL_CALL') {
    return { ...NEW_HOOK, name, kept: hook };
  }
  return {
    name,
    event,
    functionArn: target.arn,
    timeout: String(target.timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS),
    failureMode: target.failureMode ?? DEFAULT_FAILURE_MODE,
    kept: null,
  };
}

export function toHook(values: HookValues): HarnessHook {
  const { name, event, functionArn, timeout, failureMode, kept } = values;
  if (kept) return kept;
  return {
    name,
    event,
    target: { type: 'LAMBDA', arn: functionArn, timeoutSeconds: Number(timeout), failureMode },
  };
}

function nameError({ name }: HookValues, hooks: readonly HookValues[]): string | undefined {
  if (!name) return 'Enter a hook name.';
  if (!NAME_PATTERN.test(name)) return HOOK_NAME_CONSTRAINT;
  const hasOwnName = hooks.filter((hook) => hook.name === name).length === 1;
  return hasOwnName ? undefined : 'Another hook has this name.';
}

function timeoutError({ timeout }: HookValues): string | undefined {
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
    if (hook.kept || stored.some((other) => isSameValue(other, hook))) return {};
    return {
      name: nameError(hook, hooks),
      functionArn: FUNCTION_ARN_PATTERN.test(hook.functionArn)
        ? undefined
        : 'Choose a function or enter its ARN.',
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
