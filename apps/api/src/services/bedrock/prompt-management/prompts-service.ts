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
  type PromptTemplateConfiguration,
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
import {
  type PromptCaching,
  type ToolConfigurationInput,
  toToolConfigurationDto,
} from '../shared/tool-configuration.js';
import type {
  CreatePromptInput,
  PromptSettingsInput,
  UpdatePromptInput,
} from './prompt-schemas.js';
import {
  editedTemplate,
  missingCachedPart,
  promptCaching,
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

type JsonObject = Record<string, unknown>;
/** What is chosen together with the model that runs the prompt, or with the agent. */
type PromptSettings = Pick<PromptDto, keyof PromptSettingsInput>;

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
  toolConfiguration: ToolConfigurationInput;
  /** The last part of the prompt that is cached; the parts before it are cached too. */
  caching: PromptCaching;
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
    toolConfiguration: toToolConfigurationDto(
      variant?.templateConfiguration?.chat?.toolConfiguration,
    ),
    caching: promptCaching(variant?.templateConfiguration),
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

function toPromptSettings(prompt: PromptDto): PromptSettings {
  return {
    modelId: prompt.modelId,
    agentArn: prompt.agentArn,
    temperature: prompt.temperature,
    topP: prompt.topP,
    maxTokens: prompt.maxTokens,
    stopSequences: prompt.stopSequences,
    additionalModelRequestFields: prompt.additionalModelRequestFields,
  };
}

/** The variant with the settings of a request. A setting that says the same as the stored one stays. */
function withSettings(
  stored: PromptVariant | undefined,
  settings: PromptSettings,
  current: PromptSettings,
): Partial<PromptVariant> {
  const inference = stored?.inferenceConfiguration?.text;
  function pick<Value>(setting: keyof PromptSettings, storedValue: Value): Value {
    return isDeepStrictEqual(settings[setting], current[setting])
      ? storedValue
      : ((settings[setting] ?? undefined) as Value);
  }
  const stopSequences = pick('stopSequences', inference?.stopSequences);
  const text = withoutUndefined<PromptModelInferenceConfiguration>({
    ...inference,
    temperature: pick('temperature', inference?.temperature),
    topP: pick('topP', inference?.topP),
    maxTokens: pick('maxTokens', inference?.maxTokens),
    stopSequences: stopSequences?.length ? stopSequences : undefined,
  });
  return {
    modelId: pick('modelId', stored?.modelId),
    genAiResource:
      settings.agentArn === current.agentArn
        ? stored?.genAiResource
        : settings.agentArn === null
          ? undefined
          : { agent: { agentIdentifier: settings.agentArn } },
    inferenceConfiguration: text && { text },
    additionalModelRequestFields: pick(
      'additionalModelRequestFields',
      stored?.additionalModelRequestFields,
    ),
  };
}

function editedVariant(
  input: UpdatePromptInput,
  stored: PromptVariant | undefined,
  current: PromptSettings,
): PromptVariant | undefined {
  const isTemplateEdited = [input.template, input.toolConfiguration, input.caching].some(
    (part) => part !== undefined,
  );
  const templateConfiguration = isTemplateEdited
    ? editedTemplate(input, stored?.templateConfiguration)
    : stored?.templateConfiguration;
  if (!templateConfiguration) return undefined;
  if (isTemplateEdited) {
    assertCacheable(input, promptCaching(stored?.templateConfiguration), templateConfiguration);
  }
  return {
    ...stored,
    ...(input.settings && withSettings(stored, input.settings, current)),
    name: stored?.name ?? DEFAULT_VARIANT_NAME,
    templateType: templateConfiguration.chat ? 'CHAT' : 'TEXT',
    templateConfiguration,
  };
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
 * A cache point needs something in front of it. The form checks what it shows, so when it sends
 * only one of the two, the other one was changed elsewhere.
 */
function assertCacheable(
  input: UpdatePromptInput,
  storedCaching: PromptCaching,
  template: PromptTemplateConfiguration,
): void {
  const missingPart = missingCachedPart(input.caching ?? storedCaching, template);
  if (!missingPart) return;
  const editedPart = missingPart === 'tools' ? input.toolConfiguration : input.template;
  const isOneOfTwoSent = (input.caching === undefined) !== (editedPart === undefined);
  if (input.loaded && isOneOfTwoSent) throw changedSinceOpenedError(PROMPT_SUBJECT);
  throw promptValidationError(
    `The prompt has no ${missingPart} to cache. Choose another option for prompt caching.`,
  );
}

/**
 * UpdatePrompt replaces the draft and drops what a request leaves out, so the draft is read first
 * and goes back with the changes. The messages are one value, the settings are one with the model
 * that they were chosen for, and the tools are one with the choice among them.
 */
export async function updatePrompt(
  context: BedrockContext,
  id: string,
  input: UpdatePromptInput,
): Promise<PromptDto> {
  const stored = await context.agent().send(new GetPromptCommand({ promptIdentifier: id }));
  const current = toPromptDto(stored);
  const settings = toPromptSettings(current);
  assertNotChangedElsewhere(
    input.template,
    input.loaded?.template,
    toTemplateInput(current.template),
  );
  assertNotChangedElsewhere(input.settings, input.loaded?.settings, settings);
  assertNotChangedElsewhere(
    input.toolConfiguration,
    input.loaded?.toolConfiguration,
    current.toolConfiguration,
  );
  assertNotChangedElsewhere(input.caching, input.loaded?.caching, current.caching);
  const [storedVariant, ...otherVariants] = stored.variants ?? [];
  const variant = editedVariant(input, storedVariant, settings);
  if (!variant && (input.settings ?? input.toolConfiguration ?? input.caching)) {
    throw promptValidationError(
      'Enter a user message. A prompt without one keeps no settings or tools.',
    );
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
