import { changedFields } from '../../../utils/changed-fields';
import { another, named, type Rebased, rebaseForm } from '../components/rebase-form';
import {
  serviceRoleError,
  type ServiceRoleChoice,
  storedRoleText,
} from '../components/service-role';
import { formatModel } from './harness-format';
import type {
  CreateHarnessInput,
  Harness,
  HarnessMemoryInput,
  HarnessMemoryType,
  HarnessToolInput,
  UpdateHarnessInput,
} from './harness-types';

export const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreHarnessRole';
export const NAME_CONSTRAINT =
  'Up to 40 characters. Start with a letter and use letters, numbers and underscores (_).';
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/;
const POSITIVE_NUMBER_PATTERN = /^[1-9][0-9]*$/;
// The values that the service gives a harness without its own
const DEFAULT_MAX_ITERATIONS = 75;
const DEFAULT_TIMEOUT_SECONDS = 3600;

export interface HarnessFormValues {
  name: string;
  modelId: string;
  systemPrompt: string;
  toolKeys: string[];
  memoryType: HarnessMemoryType;
  /** For an existing memory. */
  memoryArn: string;
  role: ServiceRoleChoice;
  maxIterations: string;
  maxTokens: string;
  /** In seconds. */
  timeout: string;
}

export type HarnessFormErrors = Partial<
  Record<'name' | 'modelId' | 'memoryArn' | 'role' | LimitField, string>
>;

type LimitField = 'maxIterations' | 'maxTokens' | 'timeout';

export function newHarnessValues(defaultRoleName: string): HarnessFormValues {
  return {
    name: '',
    modelId: '',
    systemPrompt: '',
    toolKeys: [],
    memoryType: 'MANAGED',
    memoryArn: '',
    role: { mode: 'new', roleName: defaultRoleName },
    maxIterations: String(DEFAULT_MAX_ITERATIONS),
    maxTokens: '',
    timeout: String(DEFAULT_TIMEOUT_SECONDS),
  };
}

export function harnessValuesFrom(harness: Harness): HarnessFormValues {
  return {
    name: harness.name,
    // A model of another provider can only be replaced; the field then says which one it is
    modelId: harness.model?.provider === 'BEDROCK' ? harness.model.modelId : '',
    systemPrompt: harness.systemPrompt,
    toolKeys: [...new Set(harness.tools.map(({ key }) => key))],
    memoryType: harness.memory?.type ?? 'DISABLED',
    memoryArn: harness.memory?.type === 'EXISTING' ? (harness.memory.arn ?? '') : '',
    role: { mode: 'existing', roleArn: harness.roleArn },
    maxIterations: String(harness.maxIterations ?? ''),
    maxTokens: String(harness.maxTokens ?? ''),
    timeout: String(harness.timeoutSeconds ?? ''),
  };
}

function limitError(text: string): string | undefined {
  return POSITIVE_NUMBER_PATTERN.test(text) ? undefined : 'Enter a whole number of 1 or more.';
}

export function validateHarness(values: HarnessFormValues): HarnessFormErrors {
  return {
    name: values.name
      ? NAME_PATTERN.test(values.name)
        ? undefined
        : 'Start with a letter and use only letters, numbers and underscores, up to 40 characters.'
      : 'Enter a harness name.',
    modelId: values.modelId.trim() ? undefined : 'Choose or enter a model.',
    memoryArn:
      values.memoryType === 'EXISTING' && !values.memoryArn ? 'Choose a memory.' : undefined,
    role: serviceRoleError(values.role) ?? undefined,
    maxIterations: limitError(values.maxIterations),
    maxTokens: values.maxTokens ? limitError(values.maxTokens) : undefined,
    timeout: limitError(values.timeout),
  };
}

/** Checks only what the user changed: a stored setting that stays as it is goes nowhere. */
export function validateHarnessChanges(
  opened: Harness,
  values: HarnessFormValues,
): HarnessFormErrors {
  const changed = changedFields(harnessValuesFrom(opened), values);
  const errors = Object.entries(validateHarness(values)).filter(
    ([field]) => field in changed || (field === 'memoryArn' && 'memoryType' in changed),
  );
  return {
    ...Object.fromEntries(errors),
    // The service has no way to take a stored limit away
    ...(changed.maxTokens === '' ? { maxTokens: limitError('') } : {}),
  };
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

export function toCreateInput(values: HarnessFormValues, roleArn: string): CreateHarnessInput {
  return {
    name: values.name,
    roleArn,
    modelId: values.modelId.trim(),
    systemPrompt: values.systemPrompt,
    tools: values.toolKeys.map(toTool),
    memory: toMemory(values),
    maxIterations: Number(values.maxIterations),
    ...(values.maxTokens ? { maxTokens: Number(values.maxTokens) } : {}),
    timeoutSeconds: Number(values.timeout),
  };
}

/** What the user changed since the form was opened. `role` still has to become an ARN. */
export interface HarnessChanges extends UpdateHarnessInput {
  role?: ServiceRoleChoice;
}

export function harnessChanges(opened: Harness, values: HarnessFormValues): HarnessChanges {
  const openedValues = harnessValuesFrom(opened);
  const changed = changedFields(openedValues, values);
  const add = values.toolKeys.filter((key) => !openedValues.toolKeys.includes(key)).map(toTool);
  const remove = openedValues.toolKeys.filter((key) => !values.toolKeys.includes(key));
  // The ARN counts only with an existing memory, so another type alone decides the rest
  const { memory } = changedFields(
    { memory: toMemory(openedValues) },
    { memory: toMemory(values) },
  );
  const loaded = {
    ...(changed.modelId !== undefined ? { model: opened.model } : {}),
    ...(changed.systemPrompt !== undefined ? { systemPrompt: opened.systemPrompt } : {}),
    ...(memory ? { memory: opened.memory } : {}),
  };
  return {
    ...(changed.modelId !== undefined ? { modelId: values.modelId.trim() } : {}),
    ...(changed.systemPrompt !== undefined ? { systemPrompt: values.systemPrompt } : {}),
    ...(add.length + remove.length > 0 ? { tools: { add, remove } } : {}),
    ...(memory ? { memory } : {}),
    ...(changed.role ? { role: changed.role } : {}),
    ...(changed.maxIterations !== undefined ? { maxIterations: Number(values.maxIterations) } : {}),
    ...(changed.maxTokens !== undefined ? { maxTokens: Number(values.maxTokens) } : {}),
    ...(changed.timeout !== undefined ? { timeoutSeconds: Number(values.timeout) } : {}),
    ...(Object.keys(loaded).length > 0 ? { loaded } : {}),
  };
}

const MEMORY_TEXTS: Record<HarnessMemoryType, string> = {
  MANAGED: 'a managed memory',
  EXISTING: 'an existing memory',
  DISABLED: 'no memory',
};

/** The user's changes on top of a harness that was changed elsewhere while the form was open. */
export function rebaseHarnessValues(
  opened: Harness,
  values: HarnessFormValues,
  stored: Harness,
): Rebased<HarnessFormValues> {
  const openedValues = harnessValuesFrom(opened);
  const storedValues = harnessValuesFrom(stored);
  const removed = openedValues.toolKeys.filter((key) => !values.toolKeys.includes(key));
  const added = values.toolKeys.filter((key) => !openedValues.toolKeys.includes(key));
  const rebased = rebaseForm(
    openedValues,
    values,
    storedValues,
    {
      modelId: () => `Model ${formatModel(stored.model)}`,
      systemPrompt: another('system prompt'),
      memoryType: (type) => MEMORY_TEXTS[type],
      memoryArn: named('Memory resource'),
      role: storedRoleText,
      maxIterations: named('Maximum iterations'),
      maxTokens: named('Maximum tokens'),
      timeout: named('Timeout'),
    },
    [{ kind: 'memoryType', fields: ['memoryArn'] }],
  );
  // Tools were added and removed one by one
  const kept = storedValues.toolKeys.filter((key) => !removed.includes(key));
  return {
    ...rebased,
    values: { ...rebased.values, toolKeys: [...new Set([...kept, ...added])] },
  };
}
