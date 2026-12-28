import { changedFields } from '../../../../utils/changed-fields';
import type { ServiceRoleChoice } from '../../components/service-role';
import { limitError, toolChanges } from '../harness-form';
import type { Harness, HarnessOverrides } from '../harness-types';
import {
  type SkillErrors,
  type SkillValues,
  skillValues,
  toSkill,
  validateSkills,
} from '../skill-values';

const MAX_TEMPERATURE = 2;
const MAX_TOP_P = 1;
const MAX_TIMEOUT_SECONDS = 86_400;

export interface ParameterValues {
  key: string;
  /** JSON, or text that is not JSON. */
  value: string;
}

/** The "Configs" of the chat as typed. They start with the settings of the harness. */
export interface ChatConfigs {
  /** Empty for a model of another provider, which the chat can only replace. */
  modelId: string;
  systemPrompt: string;
  toolKeys: string[];
  skills: SkillValues[];
  temperature: string;
  topP: string;
  /** Of one call of the model. */
  modelMaxTokens: string;
  parameters: ParameterValues[];
  maxIterations: string;
  /** In seconds. */
  timeout: string;
  /** Of one request to the harness. */
  maxTokens: string;
}

export interface ChatConfigErrors {
  skills?: SkillErrors[];
  temperature?: string;
  topP?: string;
  modelMaxTokens?: string;
  /** One entry per parameter. */
  parameters?: { key?: string }[];
  maxIterations?: string;
  timeout?: string;
  maxTokens?: string;
}

const MODEL_FIELDS = ['modelId', 'temperature', 'topP', 'modelMaxTokens', 'parameters'] as const;

function parseParameter(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** The text "5" keeps its quotes, so that it stays apart from the number 5. */
function formatParameter(value: unknown): string {
  return typeof value === 'string' && parseParameter(value) === value
    ? value
    : JSON.stringify(value);
}

function numberText(value: number | null): string {
  return String(value ?? '');
}

export function chatConfigsFrom(harness: Harness): ChatConfigs {
  const { model, inference } = harness;
  return {
    modelId: model?.provider === 'BEDROCK' ? model.modelId : '',
    systemPrompt: harness.systemPrompt,
    toolKeys: [...new Set(harness.tools.map(({ key }) => key))],
    skills: harness.skills.map(skillValues),
    temperature: numberText(inference.temperature),
    topP: numberText(inference.topP),
    modelMaxTokens: numberText(inference.maxTokens),
    parameters: Object.entries(inference.additionalParams).map(([key, value]) => ({
      key,
      value: formatParameter(value),
    })),
    maxIterations: numberText(harness.maxIterations),
    timeout: numberText(harness.timeoutSeconds),
    maxTokens: numberText(harness.maxTokens),
  };
}

function rangeError(text: string, max: number): string | undefined {
  if (!text.trim()) return undefined;
  const value = Number(text);
  return value >= 0 && value <= max ? undefined : `Enter a number from 0 to ${max}.`;
}

function parameterErrors(parameters: readonly ParameterValues[]): ChatConfigErrors['parameters'] {
  const errors = parameters.map(({ key }, index) => {
    if (!key.trim()) return { key: 'Enter a name.' };
    const isRepeated = parameters.slice(0, index).some((other) => other.key.trim() === key.trim());
    return isRepeated ? { key: 'This parameter is in the list already.' } : {};
  });
  return errors.some((error) => 'key' in error) ? errors : undefined;
}

function timeoutError(text: string): string | undefined {
  if (limitError(text)) return limitError(text);
  return Number(text) > MAX_TIMEOUT_SECONDS ? 'Enter 86400 seconds or less.' : undefined;
}

/** The role of the harness stays, so a skill can only be checked for its form. */
function storedRole({ roleArn }: Harness): ServiceRoleChoice {
  return { mode: 'existing', roleArn };
}

/** What the harness has itself is not checked. */
export function validateChatConfigs(configs: ChatConfigs, harness: Harness): ChatConfigErrors {
  const stored = chatConfigsFrom(harness);
  const changed = changedFields(stored, configs);
  const { maxIterations, timeout, maxTokens, modelMaxTokens } = changed;
  return {
    skills: validateSkills(configs.skills, storedRole(harness), stored.skills),
    temperature: rangeError(changed.temperature ?? '', MAX_TEMPERATURE),
    topP: rangeError(changed.topP ?? '', MAX_TOP_P),
    modelMaxTokens: modelMaxTokens ? limitError(modelMaxTokens) : undefined,
    parameters: parameterErrors(changed.parameters ?? []),
    maxIterations: maxIterations === undefined ? undefined : limitError(maxIterations),
    timeout: timeout === undefined ? undefined : timeoutError(timeout),
    // A request can't take the limit of the harness away
    maxTokens: maxTokens === undefined ? undefined : limitError(maxTokens),
  };
}

function toOptionalNumber(text: string): number | undefined {
  return text.trim() ? Number(text) : undefined;
}

function toModel(configs: ChatConfigs): NonNullable<HarnessOverrides['model']> {
  const { parameters } = configs;
  return {
    modelId: configs.modelId,
    temperature: toOptionalNumber(configs.temperature),
    topP: toOptionalNumber(configs.topP),
    maxTokens: toOptionalNumber(configs.modelMaxTokens),
    ...(parameters.length > 0 && {
      additionalParams: Object.fromEntries(
        parameters.map(({ key, value }) => [key.trim(), parseParameter(value)]),
      ),
    }),
  };
}

/**
 * What the chat asks for in another way than the harness; undefined when nothing is different. Call
 * it only on configs without errors.
 */
export function chatOverrides(
  configs: ChatConfigs,
  harness: Harness,
): HarnessOverrides | undefined {
  const stored = chatConfigsFrom(harness);
  const changed = changedFields(stored, configs);
  const tools = toolChanges(stored.toolKeys, configs.toolKeys);
  const changesModel = configs.modelId !== '' && MODEL_FIELDS.some((field) => field in changed);
  const overrides: HarnessOverrides = {
    ...(changesModel && { model: toModel(configs) }),
    ...(changed.systemPrompt !== undefined && { systemPrompt: changed.systemPrompt }),
    ...(tools && { tools }),
    ...(changed.skills && { skills: changed.skills.map(toSkill) }),
    ...(changed.maxIterations && { maxIterations: Number(changed.maxIterations) }),
    ...(changed.maxTokens && { maxTokens: Number(changed.maxTokens) }),
    ...(changed.timeout && { timeoutSeconds: Number(changed.timeout) }),
  };
  return Object.keys(overrides).length > 0 ? overrides : undefined;
}
