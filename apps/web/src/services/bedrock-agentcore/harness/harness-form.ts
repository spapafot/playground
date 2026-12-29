import { changedFields } from '../../../utils/changed-fields';
import { type DurationValue, durationToSeconds } from '../../../utils/duration';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { describeDuration, durationOf } from '../components/durations';
import {
  describeNetwork,
  type NetworkValues,
  networkValues,
  PUBLIC_NETWORK,
  toNetwork,
  validateNetwork,
} from '../components/network-values';
import {
  describeServiceRole,
  type ServiceRoleChoice,
  serviceRoleError,
  type WithOptionalRole,
  type WithRole,
} from '../components/service-role';
import { errorsOfEdits, storedStates } from '../components/stored-values';
import type { VpcErrors } from '../components/vpc-values';
import { formatModel, resourceId } from './harness-format';
import type {
  CreateHarnessInput,
  Harness,
  HarnessMemoryInput,
  HarnessMemoryType,
  HarnessToolChanges,
  HarnessToolInput,
  UpdateHarnessInput,
} from './harness-types';
import {
  describeHook,
  type HookErrors,
  type HookValues,
  hookValues,
  toHook,
  validateHooks,
} from './hook-values';
import {
  describeSkill,
  type SkillErrors,
  type SkillValues,
  skillValues,
  toSkill,
  validateSkills,
} from './skill-values';

export const HARNESS_NAME_PREFIX = 'harness_';
export const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreHarnessDefaultServiceRole-';
export const MAX_SYSTEM_PROMPT_LENGTH = 20_000;
/** 8 hours. */
export const MAX_TIMEOUT_SECONDS = 28_800;
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/;
const POSITIVE_NUMBER_PATTERN = /^[1-9][0-9]*$/;
// The values that the service gives a harness without its own
const DEFAULT_MAX_ITERATIONS = 75;
const DEFAULT_TIMEOUT: DurationValue = { amount: '60', unit: 'minutes' };

export const MEMORY_LABELS: Record<HarnessMemoryType, string> = {
  MANAGED: 'Managed by Harness',
  EXISTING: 'Existing Memory resource',
  DISABLED: 'No memory',
};

export interface HarnessFormValues {
  name: string;
  /** Empty for a harness with a model of another provider, which the form can only replace. */
  modelId: string;
  /** What that model is called. */
  otherModel: string;
  systemPrompt: string;
  toolKeys: string[];
  memoryType: HarnessMemoryType;
  /** For an existing memory. */
  memoryArn: string;
  skills: SkillValues[];
  hooks: HookValues[];
  network: NetworkValues;
  role: ServiceRoleChoice;
  maxIterations: string;
  maxTokens: string;
  timeout: DurationValue;
}

export type HarnessFormErrors = Partial<
  Record<'name' | 'modelId' | 'systemPrompt' | 'memoryArn' | 'role' | LimitField, string>
> & {
  /** One entry per skill. */
  skills?: SkillErrors[];
  /** One entry per hook. */
  hooks?: HookErrors[];
  network?: VpcErrors;
};

type LimitField = 'maxIterations' | 'maxTokens' | 'timeout';

export function newHarnessValues(name: string, defaultRoleName: string): HarnessFormValues {
  return {
    name,
    modelId: '',
    otherModel: '',
    systemPrompt: '',
    toolKeys: [],
    memoryType: 'MANAGED',
    memoryArn: '',
    skills: [],
    hooks: [],
    network: PUBLIC_NETWORK,
    role: { mode: 'new', roleName: defaultRoleName },
    maxIterations: String(DEFAULT_MAX_ITERATIONS),
    maxTokens: '',
    timeout: DEFAULT_TIMEOUT,
  };
}

export function harnessValuesFrom(harness: Harness): HarnessFormValues {
  const { model } = harness;
  const isOfBedrock = model?.provider === 'BEDROCK';
  return {
    name: harness.name,
    modelId: isOfBedrock ? model.modelId : '',
    otherModel: model && !isOfBedrock ? formatModel(model) : '',
    systemPrompt: harness.systemPrompt,
    toolKeys: [...new Set(harness.tools.map(({ key }) => key))],
    memoryType: harness.memory?.type ?? 'DISABLED',
    memoryArn: harness.memory?.type === 'EXISTING' ? (harness.memory.arn ?? '') : '',
    skills: harness.skills.map(skillValues),
    hooks: harness.hooks.map(hookValues),
    network: networkValues(harness),
    role: { mode: 'existing', roleArn: harness.roleArn },
    maxIterations: String(harness.maxIterations ?? ''),
    maxTokens: String(harness.maxTokens ?? ''),
    timeout: durationOf(harness.timeoutSeconds),
  };
}

export function limitError(text: string): string | undefined {
  return POSITIVE_NUMBER_PATTERN.test(text) ? undefined : 'Enter a whole number of 1 or more.';
}

function timeoutError(value: DurationValue): string | undefined {
  const seconds = durationToSeconds(value);
  if (!seconds) return 'Enter a whole number of 1 or more.';
  return seconds > MAX_TIMEOUT_SECONDS ? 'Enter at most 480 minutes (8 hours).' : undefined;
}

/** A skill or hook that `stored` has is not checked. */
export function validateHarness(
  values: HarnessFormValues,
  stored?: Pick<HarnessFormValues, 'skills' | 'hooks'>,
): HarnessFormErrors {
  const network = validateNetwork(values.network);
  return {
    name: values.name
      ? NAME_PATTERN.test(values.name)
        ? undefined
        : 'Start with a letter and use only letters, numbers and underscores, up to 40 characters.'
      : 'Enter a harness name.',
    modelId: values.modelId ? undefined : 'Choose a model.',
    systemPrompt:
      values.systemPrompt.length > MAX_SYSTEM_PROMPT_LENGTH
        ? 'Use up to 20,000 characters.'
        : undefined,
    memoryArn:
      values.memoryType === 'EXISTING' && !values.memoryArn ? 'Choose a memory.' : undefined,
    skills: validateSkills(values.skills, values.role, stored?.skills),
    hooks: validateHooks(values.hooks, stored?.hooks),
    network: Object.values(network).some(Boolean) ? network : undefined,
    role: serviceRoleError(values.role) ?? undefined,
    maxIterations: limitError(values.maxIterations),
    maxTokens: values.maxTokens ? limitError(values.maxTokens) : undefined,
    timeout: timeoutError(values.timeout),
  };
}

const MEMORY_FIELDS = ['memoryType', 'memoryArn'] as const;

/** A value that was stored when the form was `firstOpened`, or is now (`opened`), blocks nothing. */
export function validateHarnessChanges(
  values: HarnessFormValues,
  firstOpened: HarnessFormValues,
  opened = firstOpened,
): HarnessFormErrors {
  const stored = storedStates(firstOpened, opened);
  const errors = validateHarness(values, {
    skills: stored.flatMap(({ skills }) => skills),
    hooks: stored.flatMap(({ hooks }) => hooks),
  });
  return errorsOfEdits(
    {
      ...errors,
      maxTokens: values.maxTokens
        ? errors.maxTokens
        : 'The maximum can be changed but not removed.',
    },
    values,
    stored,
    { memoryArn: MEMORY_FIELDS, skills: ['skills', 'role'] },
  );
}

function toMemory({ memoryType, memoryArn }: HarnessFormValues): HarnessMemoryInput {
  return memoryType === 'EXISTING'
    ? { type: 'EXISTING', arn: memoryArn }
    : ({ type: memoryType } as HarnessMemoryInput);
}

/** "agentcore_gateway:orders-a1b2c3d4e5" and, for a built-in tool, "agentcore_browser:". */
function toTool(key: string): HarnessToolInput {
  const separator = key.indexOf(':');
  const id = key.slice(separator + 1);
  return { type: key.slice(0, separator), ...(id ? { id } : {}) };
}

export function toCreateInput(values: HarnessFormValues): WithRole<CreateHarnessInput> {
  return {
    name: values.name,
    role: values.role,
    modelId: values.modelId,
    systemPrompt: values.systemPrompt,
    tools: values.toolKeys.map(toTool),
    skills: values.skills.map(toSkill),
    hooks: values.hooks.map(toHook),
    memory: toMemory(values),
    network: toNetwork(values.network),
    maxIterations: Number(values.maxIterations),
    ...(values.maxTokens ? { maxTokens: Number(values.maxTokens) } : {}),
    timeoutSeconds: durationToSeconds(values.timeout) ?? 0,
  };
}

export function toolChanges(
  opened: readonly string[],
  current: readonly string[],
): HarnessToolChanges | undefined {
  const add = current.filter((key) => !opened.includes(key)).map(toTool);
  const remove = opened.filter((key) => !current.includes(key));
  return add.length + remove.length > 0 ? { add, remove } : undefined;
}

/** What the user changed since the form was opened. */
export function harnessChanges(
  opened: Harness,
  values: HarnessFormValues,
): WithOptionalRole<UpdateHarnessInput> {
  const openedValues = harnessValuesFrom(opened);
  const changed = changedFields(openedValues, values);
  const tools = toolChanges(openedValues.toolKeys, values.toolKeys);
  // The ARN counts only with an existing memory, so another type alone decides the rest
  const { memory, network } = changedFields(
    { memory: toMemory(openedValues), network: toNetwork(openedValues.network) },
    { memory: toMemory(values), network: toNetwork(values.network) },
  );
  const timeoutSeconds = durationToSeconds(values.timeout);
  const { networkMode, vpc } = opened;
  // A new role may read the skills that the form shows, so they must still be all
  const dependsOnSkills = changed.skills !== undefined || changed.role?.mode === 'new';
  const loaded = {
    ...(changed.modelId !== undefined ? { model: opened.model } : {}),
    ...(changed.systemPrompt !== undefined ? { systemPrompt: opened.systemPrompt } : {}),
    ...(dependsOnSkills ? { skills: opened.skills } : {}),
    ...(changed.hooks ? { hooks: opened.hooks } : {}),
    ...(memory ? { memory: opened.memory } : {}),
    ...(network ? { network: { networkMode, vpc } } : {}),
  };
  return {
    ...(changed.modelId !== undefined ? { modelId: values.modelId } : {}),
    ...(changed.systemPrompt !== undefined ? { systemPrompt: values.systemPrompt } : {}),
    ...(tools ? { tools } : {}),
    ...(changed.skills ? { skills: values.skills.map(toSkill) } : {}),
    ...(changed.hooks ? { hooks: values.hooks.map(toHook) } : {}),
    ...(memory ? { memory } : {}),
    ...(network ? { network } : {}),
    ...(changed.role ? { role: changed.role } : {}),
    ...(changed.maxIterations !== undefined ? { maxIterations: Number(values.maxIterations) } : {}),
    ...(changed.maxTokens !== undefined ? { maxTokens: Number(values.maxTokens) } : {}),
    // The same time in another unit is no change
    ...(timeoutSeconds !== null && timeoutSeconds !== opened.timeoutSeconds
      ? { timeoutSeconds }
      : {}),
    ...(Object.keys(loaded).length > 0 ? { loaded } : {}),
  };
}

/**
 * The user's changes in a harness that was changed elsewhere while the form was open. The skills,
 * the hooks and the network are one value each, so they stay in one piece.
 */
export function reapplyHarnessEdits(
  opened: HarnessFormValues,
  current: HarnessFormValues,
  reopened: HarnessFormValues,
): HarnessFormValues {
  // Tools are added and removed one by one
  const added = current.toolKeys.filter((key) => !opened.toolKeys.includes(key));
  const removed = opened.toolKeys.filter((key) => !current.toolKeys.includes(key));
  const kept = reopened.toolKeys.filter((key) => !removed.includes(key));
  return {
    ...reapplyFields(opened, current, reopened, [MEMORY_FIELDS]),
    toolKeys: [...new Set([...kept, ...added])],
  };
}

/**
 * What the fields say, to name the stored values that a save replaces. The tools are left out: a
 * save changes only those that the user added or removed.
 */
export function describeHarness(values: HarnessFormValues): FieldTexts {
  return {
    Model: values.modelId || values.otherModel,
    'System prompt': values.systemPrompt,
    Memory: MEMORY_LABELS[values.memoryType],
    'Memory resource': values.memoryType === 'EXISTING' ? resourceId(values.memoryArn) : '',
    Skills: values.skills.map((skill) => describeSkill(toSkill(skill))).join('; '),
    'Lifecycle hooks': values.hooks.map((hook) => describeHook(toHook(hook))).join('; '),
    ...describeNetwork(values.network),
    'Service role': describeServiceRole(values.role),
    'Max iterations': values.maxIterations,
    'Max tokens': values.maxTokens,
    'Timeout duration': describeDuration(values.timeout),
  };
}
