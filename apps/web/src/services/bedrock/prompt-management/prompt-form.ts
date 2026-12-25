import { isSameJson } from '../../../utils/json';
import type { ConverseRequest } from '../catalog/catalog-types';
import type { JsonObject, Prompt, PromptChanges, PromptMessage, PromptParts } from './prompt-types';

export const MAX_DESCRIPTION_LENGTH = 200;
export const MAX_STOP_SEQUENCES = 4;
export const NAME_CONSTRAINT =
  'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 100 characters.';
const NAME_PATTERN = /^([0-9a-zA-Z][_-]?){1,100}$/;
const KMS_KEY_ARN_PATTERN = /^arn:aws:kms:[a-z0-9-]+:[0-9]{12}:key\/[a-zA-Z0-9-]{36}$/;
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
  return NAME_PATTERN.test(name) ? undefined : NAME_CONSTRAINT;
}

export function validatePromptDescription(description: string): string | undefined {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? 'The description can have up to 200 characters.'
    : undefined;
}

export function validateKmsKeyArn(kmsKeyArn: string): string | undefined {
  return KMS_KEY_ARN_PATTERN.test(kmsKeyArn.trim())
    ? undefined
    : 'Choose a key or enter its ARN. Prompts take no alias.';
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

/** Blank text means that there are no additional fields. */
function parseJsonObject(text: string): JsonObject | null | undefined {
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

/** Only what the user changed; call it on a form without errors. */
export function changedPromptFields(
  opened: PromptFormValues,
  values: PromptFormValues,
): PromptChanges {
  const changes: PromptChanges = {};
  if (!isSameTemplate(opened, values)) {
    changes.template = { system: values.system, messages: values.messages };
  }
  if (values.modelId !== opened.modelId) changes.modelId = values.modelId;
  for (const field of ['temperature', 'topP', 'maxTokens'] as const) {
    if (values[field] !== opened[field]) changes[field] = toNumber(values[field]);
  }
  if (JSON.stringify(values.stopSequences) !== JSON.stringify(opened.stopSequences)) {
    changes.stopSequences = values.stopSequences;
  }
  if (!isSameJson(values.additionalFields.trim(), opened.additionalFields)) {
    changes.additionalModelRequestFields = parseJsonObject(values.additionalFields) ?? null;
  }
  return changes;
}

export function promptParts({ template, additionalModelRequestFields }: Prompt): PromptParts {
  return {
    template: template && { system: template.system, messages: template.messages },
    additionalModelRequestFields,
  };
}

function withTestValues(text: string, testValues: Record<string, string>): string {
  return text.replace(
    VARIABLE_PATTERN,
    (placeholder, name: string) => testValues[name] ?? placeholder,
  );
}

/** The Converse call that runs the prompt with its variables filled in. */
export function toTestRequest(
  values: PromptFormValues,
  testValues: Record<string, string>,
): ConverseRequest {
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
  };
}
