import { changedFields } from '../../../utils/changed-fields';
import { errorsOfChanges, type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import {
  describeServiceRole,
  type ServiceRoleChoice,
  serviceRoleError,
  type WithOptionalRole,
  type WithRole,
} from '../components/service-role';
import { formatModel, resourceId } from './harness-format';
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

export const MEMORY_LABELS: Record<HarnessMemoryType, string> = {
  MANAGED: 'Managed memory',
  EXISTING: 'Existing memory',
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
    otherModel: '',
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

const MEMORY_FIELDS = ['memoryType', 'memoryArn'] as const;

/** A setting that was stored when the form was `firstOpened` does not block another change. */
export function validateHarnessChanges(
  values: HarnessFormValues,
  firstOpened: HarnessFormValues,
): HarnessFormErrors {
  const errors = errorsOfChanges(validateHarness(values), values, firstOpened, {
    memoryArn: MEMORY_FIELDS,
  });
  const hasNoLimit = firstOpened.maxTokens !== '' && values.maxTokens === '';
  return {
    ...errors,
    ...(hasNoLimit ? { maxTokens: 'The maximum can be changed but not removed.' } : {}),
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

export function toCreateInput(values: HarnessFormValues): WithRole<CreateHarnessInput> {
  return {
    name: values.name,
    role: values.role,
    modelId: values.modelId.trim(),
    systemPrompt: values.systemPrompt,
    tools: values.toolKeys.map(toTool),
    memory: toMemory(values),
    maxIterations: Number(values.maxIterations),
    ...(values.maxTokens ? { maxTokens: Number(values.maxTokens) } : {}),
    timeoutSeconds: Number(values.timeout),
  };
}

/** What the user changed since the form was opened. */
export function harnessChanges(
  opened: Harness,
  values: HarnessFormValues,
): WithOptionalRole<UpdateHarnessInput> {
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

/** The user's changes in a harness that was changed elsewhere while the form was open. */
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
    'Service role': describeServiceRole(values.role),
    'Maximum iterations': values.maxIterations,
    'Maximum tokens': values.maxTokens,
    Timeout: values.timeout,
  };
}
