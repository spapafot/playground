import { isSameJson } from '../../../utils/json';
import type { ConverseRequest, PromptCaching, ToolConfiguration } from '../catalog/catalog-types';
import type {
  JsonObject,
  Prompt,
  PromptChanges,
  PromptMessage,
  PromptParts,
  PromptSettings,
} from './prompt-types';

const MAX_DESCRIPTION_LENGTH = 200;
const MAX_NAME_LENGTH = 50;
export const MAX_STOP_SEQUENCES = 4;
export const NAME_CONSTRAINT =
  'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 50 characters.';
export const DESCRIPTION_CONSTRAINT = 'The description can have up to 200 characters.';
// Bedrock's pattern for the names of prompts and variables
const NAME_PATTERN = /^([0-9a-zA-Z][_-]?){1,100}$/;
const VARIABLE_PATTERN = /\{\{\s*([^{}]+?)\s*\}\}/g;
const MAX_VARIABLES = 20;

/** The prompt builder as typed; numbers stay text until they are checked. */
export interface PromptFormValues {
  system: string;
  messages: PromptMessage[];
  /** Empty until a model is chosen. */
  modelId: string;
  temperature: string;
  topP: string;
  maxTokens: string;
  stopSequences: string[];
  additionalFields: string;
  toolConfiguration: ToolConfiguration;
  caching: PromptCaching;
}

export interface PromptFormErrors {
  /** One per message. */
  messages: (string | undefined)[];
  variables?: string;
  temperature?: string;
  topP?: string;
  maxTokens?: string;
  /** One per stop sequence. */
  stopSequences: (string | undefined)[];
  additionalFields?: string;
  caching?: string;
}

function numberText(value: number | null): string {
  return value === null ? '' : String(value);
}

export function valuesFromPrompt(prompt: Prompt): PromptFormValues {
  const { template, additionalModelRequestFields: fields } = prompt;
  return {
    system: template?.system ?? '',
    messages: template?.messages ?? [{ role: 'user', text: '' }],
    modelId: prompt.modelId ?? '',
    temperature: numberText(prompt.temperature),
    topP: numberText(prompt.topP),
    maxTokens: numberText(prompt.maxTokens),
    stopSequences: prompt.stopSequences,
    additionalFields: fields ? JSON.stringify(fields, null, 2) : '',
    toolConfiguration: prompt.toolConfiguration,
    caching: prompt.caching,
  };
}

function textsOf({ system, messages }: Pick<PromptFormValues, 'system' | 'messages'>): string[] {
  return [system, ...messages.map((message) => message.text)];
}

/** The variables of the prompt, each name once, in the order they appear. */
export function variablesIn(values: Pick<PromptFormValues, 'system' | 'messages'>): string[] {
  const names = textsOf(values).flatMap((text) =>
    [...text.matchAll(VARIABLE_PATTERN)].map((match) => match[1] ?? ''),
  );
  return [...new Set(names)];
}

export function validatePromptName(name: string): string | undefined {
  if (!name) return 'Enter a name.';
  const isValid = NAME_PATTERN.test(name) && name.length <= MAX_NAME_LENGTH;
  return isValid ? undefined : NAME_CONSTRAINT;
}

export function validatePromptDescription(description: string): string | undefined {
  return description.length > MAX_DESCRIPTION_LENGTH ? DESCRIPTION_CONSTRAINT : undefined;
}

function probabilityError(text: string): string | undefined {
  if (!text.trim()) return undefined;
  const value = Number(text);
  return value >= 0 && value <= 1 ? undefined : 'Enter a number from 0 to 1.';
}

function maxTokensError(text: string): string | undefined {
  if (!text.trim()) return undefined;
  const value = Number(text);
  return Number.isInteger(value) && value >= 1 ? undefined : 'Enter a whole number of at least 1.';
}

function stopSequenceErrors(stopSequences: readonly string[]): (string | undefined)[] {
  return stopSequences.map((sequence, index) => {
    if (!sequence) return 'Enter a stop sequence or remove it.';
    return stopSequences.indexOf(sequence) < index ? 'This stop sequence is repeated.' : undefined;
  });
}

/** Null for blank text, undefined for text that is not a JSON object. */
export function parseJsonObject(text: string): JsonObject | null | undefined {
  if (!text.trim()) return null;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as JsonObject)
      : undefined;
  } catch {
    return undefined;
  }
}

function variablesError(names: readonly string[]): string | undefined {
  if (names.length > MAX_VARIABLES) return `A prompt can have up to ${MAX_VARIABLES} variables.`;
  const invalidName = names.find((name) => !NAME_PATTERN.test(name));
  return invalidName === undefined
    ? undefined
    : `The name of the variable {{${invalidName}}} can have only letters, digits, _ and -.`;
}

function isSameTemplate(first: PromptFormValues, second: PromptFormValues): boolean {
  const contentOf = ({ system, messages }: PromptFormValues) => JSON.stringify([system, messages]);
  return contentOf(first) === contentOf(second);
}

function areSameTools(first: PromptFormValues, second: PromptFormValues): boolean {
  return JSON.stringify(first.toolConfiguration) === JSON.stringify(second.toolConfiguration);
}

/** A part that is cached has to be there, unless the prompt was opened without it. */
function cachingError(values: PromptFormValues, opened: PromptFormValues): string | undefined {
  const isSameCaching = values.caching === opened.caching;
  const { tools } = values.toolConfiguration;
  if (values.caching === 'TOOLS' && tools.length === 0) {
    return isSameCaching && areSameTools(values, opened)
      ? undefined
      : 'The prompt has no tools. Configure tools or choose another option.';
  }
  if (values.caching === 'SYSTEM' && !values.system) {
    return isSameCaching && values.system === opened.system
      ? undefined
      : 'The prompt has no system instructions. Enter them or choose another option.';
  }
  return undefined;
}

/**
 * `prompt` is the one that the builder was opened with: what it holds passes as long as the user
 * leaves it alone, also when the form would refuse it as new input.
 */
export function validatePromptForm(values: PromptFormValues, prompt: Prompt): PromptFormErrors {
  const opened = valuesFromPrompt(prompt);
  const isTemplateStored = prompt.template !== null && isSameTemplate(values, opened);
  const areSequencesStored =
    JSON.stringify(values.stopSequences) === JSON.stringify(opened.stopSequences);
  return {
    messages: values.messages.map(({ text }) =>
      text.trim() || isTemplateStored ? undefined : 'Enter a message.',
    ),
    variables: isTemplateStored ? undefined : variablesError(variablesIn(values)),
    temperature:
      values.temperature === opened.temperature ? undefined : probabilityError(values.temperature),
    topP: values.topP === opened.topP ? undefined : probabilityError(values.topP),
    maxTokens: values.maxTokens === opened.maxTokens ? undefined : maxTokensError(values.maxTokens),
    stopSequences: areSequencesStored
      ? values.stopSequences.map(() => undefined)
      : stopSequenceErrors(values.stopSequences),
    additionalFields:
      parseJsonObject(values.additionalFields) === undefined ? 'Enter a JSON object.' : undefined,
    caching: cachingError(values, opened),
  };
}

export function hasPromptErrors({ messages, stopSequences, ...errors }: PromptFormErrors): boolean {
  return [...messages, ...stopSequences, ...Object.values(errors)].some(
    (error) => error !== undefined,
  );
}

function toNumber(text: string): number | null {
  return text.trim() ? Number(text) : null;
}

function areSameSettings(first: PromptFormValues, second: PromptFormValues): boolean {
  const settingsOf = (values: PromptFormValues) =>
    JSON.stringify([
      values.modelId,
      values.temperature,
      values.topP,
      values.maxTokens,
      values.stopSequences,
    ]);
  return (
    settingsOf(first) === settingsOf(second) &&
    isSameJson(first.additionalFields.trim(), second.additionalFields.trim())
  );
}

/** The settings as the form shows them. A prompt runs on its agent until a model is chosen. */
export function promptSettings(values: PromptFormValues, prompt: Prompt): PromptSettings {
  return {
    modelId: values.modelId || null,
    agentArn: values.modelId ? null : prompt.agentArn,
    temperature: toNumber(values.temperature),
    topP: toNumber(values.topP),
    maxTokens: toNumber(values.maxTokens),
    stopSequences: values.stopSequences,
    additionalModelRequestFields: parseJsonObject(values.additionalFields) ?? null,
  };
}

/**
 * Only what the user changed since `prompt` was opened; call it on a form without errors. The
 * settings go together, because they are chosen for the model.
 */
export function changedPromptFields(prompt: Prompt, values: PromptFormValues): PromptChanges {
  const opened = valuesFromPrompt(prompt);
  const changes: PromptChanges = {};
  if (!isSameTemplate(opened, values)) {
    changes.template = { system: values.system, messages: values.messages };
  }
  if (!areSameSettings(opened, values)) changes.settings = promptSettings(values, prompt);
  if (!areSameTools(opened, values)) changes.toolConfiguration = values.toolConfiguration;
  if (opened.caching !== values.caching) changes.caching = values.caching;
  return changes;
}

/**
 * The changes for a prompt that was changed elsewhere meanwhile. When that took away the part that
 * is cached, or cached a part that this form took away, both go back to what the form shows.
 */
export function withCachedPart(
  changes: PromptChanges,
  values: PromptFormValues,
  stored: PromptParts,
): PromptChanges {
  const caching = changes.caching ?? stored.caching;
  const { tools } = changes.toolConfiguration ?? stored.toolConfiguration;
  const template = changes.template ?? stored.template;
  if (caching === 'TOOLS' && tools.length === 0) {
    return {
      ...changes,
      caching: values.caching,
      toolConfiguration: values.toolConfiguration,
    };
  }
  if (caching === 'SYSTEM' && !template?.system) {
    return {
      ...changes,
      caching: values.caching,
      template: { system: values.system, messages: values.messages },
    };
  }
  return changes;
}

export function promptParts(prompt: Prompt): PromptParts {
  const { template } = prompt;
  return {
    template: template && { system: template.system, messages: template.messages },
    settings: {
      modelId: prompt.modelId,
      agentArn: prompt.agentArn,
      temperature: prompt.temperature,
      topP: prompt.topP,
      maxTokens: prompt.maxTokens,
      stopSequences: prompt.stopSequences,
      additionalModelRequestFields: prompt.additionalModelRequestFields,
    },
    toolConfiguration: prompt.toolConfiguration,
    caching: prompt.caching,
  };
}

/** By the name of the variable; one without a value stays in the prompt as it is. A Map, because "constructor" is a valid name too. */
export type TestValues = ReadonlyMap<string, string>;

function withTestValues(text: string, testValues: TestValues): string {
  return text.replace(
    VARIABLE_PATTERN,
    (placeholder, name: string) => testValues.get(name) || placeholder,
  );
}

/** The Converse call that runs the prompt with its variables filled in. */
export function toTestRequest(values: PromptFormValues, testValues: TestValues): ConverseRequest {
  return {
    modelId: values.modelId,
    system: withTestValues(values.system, testValues) || undefined,
    messages: values.messages.map(({ role, text }) => ({
      role: role === 'assistant' ? 'assistant' : 'user',
      text: withTestValues(text, testValues),
    })),
    inferenceConfig: {
      temperature: toNumber(values.temperature) ?? undefined,
      topP: toNumber(values.topP) ?? undefined,
      maxTokens: toNumber(values.maxTokens) ?? undefined,
      stopSequences: values.stopSequences,
    },
    additionalModelRequestFields: parseJsonObject(values.additionalFields) ?? undefined,
    toolConfiguration:
      values.toolConfiguration.tools.length > 0 ? values.toolConfiguration : undefined,
    caching: values.caching === 'NONE' ? undefined : values.caching,
  };
}
