import { isDeepStrictEqual } from 'node:util';
import {
  CreatePromptCommand,
  CreatePromptVersionCommand,
  type CreatePromptVersionResponse,
  DeletePromptCommand,
  GetPromptCommand,
  type GetPromptResponse,
  ListPromptsCommand,
  type PromptModelInferenceConfiguration,
  type PromptSummary,
  type PromptVariant,
  UpdatePromptCommand,
} from '@aws-sdk/client-bedrock-agent';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import type { BedrockContext } from '../bedrock-context.js';
import {
  getAgentResourceTags,
  saveAgentResourceTags,
  type SaveTagsInput,
  type TagMap,
} from '../shared/bedrock-tags.js';
import type {
  CreatePromptInput,
  PromptTemplateInput,
  UpdatePromptInput,
} from './prompt-schemas.js';
import {
  editedTemplate,
  promptValidationError,
  type PromptTemplateDto,
  toPromptTemplateDto,
} from './prompt-template.js';

const DRAFT_VERSION = 'DRAFT';
/** The name the AWS documentation gives the first variant. Bedrock takes one per prompt. */
const DEFAULT_VARIANT_NAME = 'variantOne';
/** Bedrock keeps single precision numbers: 0.9 comes back as 0.8999999761581421. */
const SIGNIFICANT_DIGITS = 6;
const PROMPT_SUBJECT = 'The prompt';
const VARIANT_SETTINGS = [
  'modelId',
  'temperature',
  'topP',
  'maxTokens',
  'stopSequences',
  'additionalModelRequestFields',
] as const;

type JsonObject = Record<string, unknown>;

export interface PromptSummaryDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  /** DRAFT or a version number. */
  version: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PromptDto extends PromptSummaryDto {
  kmsKeyArn: string | null;
  modelId: string | null;
  /** The agent that runs the prompt instead of a model. */
  agentArn: string | null;
  /** Null until the first save in the prompt builder. */
  template: PromptTemplateDto | null;
  temperature: number | null;
  topP: number | null;
  maxTokens: number | null;
  stopSequences: string[];
  additionalModelRequestFields: JsonObject | null;
  toolNames: string[];
}

function roundedOrNull(value: number | undefined): number | null {
  return value === undefined ? null : Number(value.toPrecision(SIGNIFICANT_DIGITS));
}

export function toPromptSummaryDto(
  prompt: PromptSummary | GetPromptResponse | CreatePromptVersionResponse,
): PromptSummaryDto {
  return {
    id: prompt.id ?? '',
    arn: prompt.arn ?? '',
    name: prompt.name ?? '',
    description: prompt.description || null,
    version: prompt.version ?? '',
    createdAt: prompt.createdAt?.toISOString() ?? null,
    updatedAt: prompt.updatedAt?.toISOString() ?? null,
  };
}

function toJsonObject(value: unknown): JsonObject | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonObject)
    : null;
}

export function toPromptDto(prompt: GetPromptResponse): PromptDto {
  const variant = prompt.variants?.[0];
  const inference = variant?.inferenceConfiguration?.text;
  const tools = variant?.templateConfiguration?.chat?.toolConfiguration?.tools ?? [];
  return {
    ...toPromptSummaryDto(prompt),
    kmsKeyArn: prompt.customerEncryptionKeyArn ?? null,
    modelId: variant?.modelId ?? null,
    agentArn: variant?.genAiResource?.agent?.agentIdentifier ?? null,
    template: toPromptTemplateDto(variant?.templateType ?? '', variant?.templateConfiguration),
    temperature: roundedOrNull(inference?.temperature),
    topP: roundedOrNull(inference?.topP),
    maxTokens: inference?.maxTokens ?? null,
    stopSequences: inference?.stopSequences ?? [],
    additionalModelRequestFields: toJsonObject(variant?.additionalModelRequestFields),
    toolNames: tools.flatMap((tool) => (tool.toolSpec?.name ? [tool.toolSpec.name] : [])),
  };
}

async function listPromptSummaries(
  context: BedrockContext,
  promptIdentifier?: string,
): Promise<PromptSummaryDto[]> {
  const summaries: PromptSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .agent()
      .send(new ListPromptsCommand({ promptIdentifier, nextToken }));
    summaries.push(...(response.promptSummaries ?? []).map(toPromptSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return summaries;
}

export function listPrompts(context: BedrockContext): Promise<PromptSummaryDto[]> {
  return listPromptSummaries(context);
}

export async function listPromptVersions(
  context: BedrockContext,
  id: string,
): Promise<PromptSummaryDto[]> {
  const summaries = await listPromptSummaries(context, id);
  return summaries.filter((prompt) => prompt.version !== DRAFT_VERSION);
}

/** The working draft, or the version with this number. */
export async function getPrompt(
  context: BedrockContext,
  id: string,
  promptVersion?: string,
): Promise<PromptDto> {
  return toPromptDto(
    await context.agent().send(new GetPromptCommand({ promptIdentifier: id, promptVersion })),
  );
}

export async function createPrompt(
  context: BedrockContext,
  { name, description, kmsKeyArn, tags }: CreatePromptInput,
): Promise<PromptDto> {
  return toPromptDto(
    await context.agent().send(
      new CreatePromptCommand({
        name,
        description: description || undefined,
        customerEncryptionKeyArn: kmsKeyArn,
        tags,
      }),
    ),
  );
}

function withoutUndefined<Fields extends object>(fields: Fields): Fields | undefined {
  return Object.values(fields).some((value) => value !== undefined) ? fields : undefined;
}

/** Undefined keeps the stored setting, null removes it. */
function pick<Value>(edited: Value | null | undefined, stored: Value | undefined) {
  return edited === undefined ? stored : (edited ?? undefined);
}

function editedInference(
  input: UpdatePromptInput,
  stored: PromptModelInferenceConfiguration | undefined,
): PromptModelInferenceConfiguration | undefined {
  const stopSequences = pick(input.stopSequences, stored?.stopSequences);
  return withoutUndefined({
    ...stored,
    temperature: pick(input.temperature, stored?.temperature),
    topP: pick(input.topP, stored?.topP),
    maxTokens: pick(input.maxTokens, stored?.maxTokens),
    stopSequences: stopSequences?.length ? stopSequences : undefined,
  });
}

function editedVariant(
  input: UpdatePromptInput,
  stored: PromptVariant | undefined,
): PromptVariant | undefined {
  const templateConfiguration = input.template
    ? editedTemplate(input.template, stored?.templateConfiguration)
    : stored?.templateConfiguration;
  if (!templateConfiguration) return undefined;
  const inference = editedInference(input, stored?.inferenceConfiguration?.text);
  return {
    ...stored,
    name: stored?.name ?? DEFAULT_VARIANT_NAME,
    templateType: templateConfiguration.chat ? 'CHAT' : 'TEXT',
    templateConfiguration,
    modelId: input.modelId ?? stored?.modelId,
    // A prompt runs on a model or on an agent
    genAiResource: input.modelId ? undefined : stored?.genAiResource,
    inferenceConfiguration: inference && { text: inference },
    additionalModelRequestFields:
      input.additionalModelRequestFields === undefined
        ? stored?.additionalModelRequestFields
        : (input.additionalModelRequestFields ?? undefined),
  };
}

function hasVariantSettings(input: UpdatePromptInput): boolean {
  return VARIANT_SETTINGS.some((setting) => input[setting] !== undefined);
}

function toTemplateInput(template: PromptTemplateDto | null) {
  return template && { system: template.system, messages: template.messages };
}

/** Refuses a value that was changed on both sides since the form was opened. */
function assertNotChangedElsewhere(desired: unknown, loaded: unknown, current: unknown): void {
  if (desired === undefined || loaded === undefined) return;
  if (isDeepStrictEqual(current, loaded) || isDeepStrictEqual(current, desired)) return;
  throw changedSinceOpenedError(PROMPT_SUBJECT);
}

/**
 * UpdatePrompt replaces the draft and drops what a request leaves out, so the draft is read first
 * and goes back with the changes. The messages and the additional fields are one value each.
 */
export async function updatePrompt(
  context: BedrockContext,
  id: string,
  input: UpdatePromptInput,
): Promise<PromptDto> {
  const stored = await context.agent().send(new GetPromptCommand({ promptIdentifier: id }));
  const current = toPromptDto(stored);
  const template: PromptTemplateInput | undefined = input.template;
  assertNotChangedElsewhere(template, input.loaded?.template, toTemplateInput(current.template));
  assertNotChangedElsewhere(
    input.additionalModelRequestFields,
    input.loaded?.additionalModelRequestFields,
    current.additionalModelRequestFields,
  );
  const [storedVariant, ...otherVariants] = stored.variants ?? [];
  const variant = editedVariant(input, storedVariant);
  if (!variant && hasVariantSettings(input)) {
    throw promptValidationError('Enter a user message. A prompt without one keeps no settings.');
  }
  return toPromptDto(
    await context.agent().send(
      new UpdatePromptCommand({
        promptIdentifier: id,
        name: input.name ?? stored.name,
        description: (input.description ?? stored.description) || undefined,
        customerEncryptionKeyArn: stored.customerEncryptionKeyArn,
        defaultVariant: variant && (stored.defaultVariant ?? variant.name),
        variants: variant && [variant, ...otherVariants],
      }),
    ),
  );
}

/** Without a version the prompt goes with every version. */
export async function deletePrompt(
  context: BedrockContext,
  id: string,
  promptVersion?: string,
): Promise<void> {
  await context.agent().send(new DeletePromptCommand({ promptIdentifier: id, promptVersion }));
}

export async function createPromptVersion(
  context: BedrockContext,
  id: string,
  description: string | undefined,
): Promise<PromptSummaryDto> {
  return toPromptSummaryDto(
    await context.agent().send(
      new CreatePromptVersionCommand({
        promptIdentifier: id,
        description: description || undefined,
      }),
    ),
  );
}

async function promptArn(context: BedrockContext, id: string): Promise<string> {
  return (await getPrompt(context, id)).arn;
}

export async function getPromptTags(context: BedrockContext, id: string): Promise<TagMap> {
  return getAgentResourceTags(context.agent(), await promptArn(context, id));
}

export async function setPromptTags(
  context: BedrockContext,
  id: string,
  input: SaveTagsInput,
): Promise<void> {
  await saveAgentResourceTags(context.agent(), await promptArn(context, id), input);
}
