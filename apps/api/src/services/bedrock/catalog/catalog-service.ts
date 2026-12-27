import { GetFoundationModelCommand } from '@aws-sdk/client-bedrock';
import {
  type ContentBlock,
  ConverseCommand,
  type ConverseCommandInput,
  type ConverseCommandOutput,
  ConverseStreamCommand,
  type ConverseStreamOutput,
  CountTokensCommand,
  type InferenceConfiguration,
  type Message,
  type SystemContentBlock,
} from '@aws-sdk/client-bedrock-runtime';
import { type ApiError, toApiError } from '../../../emulator/errors.js';
import type { BedrockContext } from '../bedrock-context.js';
import { type FoundationModelDto, toFoundationModelDto } from '../shared/shared-service.js';
import {
  cachedPartsOf,
  type PromptCaching,
  type ToolConfigurationInput,
  toToolConfiguration,
  withCachePoint,
} from '../shared/tool-configuration.js';

export type ChatRole = 'user' | 'assistant';

/** One turn of a Bedrock playground conversation; Playground sends text only. */
export interface ChatMessageInput {
  role: ChatRole;
  text: string;
}

export interface InferenceSettingsInput {
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  stopSequences?: string[];
}

export interface ConverseInput {
  /** A foundation model id or ARN, or a system inference profile id or ARN. */
  modelId: string;
  /** The system prompt; an empty or missing one is not sent. */
  system?: string;
  messages: ChatMessageInput[];
  inferenceConfig?: InferenceSettingsInput;
  /** Settings that only this model knows, as Converse takes them. */
  additionalModelRequestFields?: ConverseCommandInput['additionalModelRequestFields'];
}

export interface PromptRunInput extends ConverseInput {
  toolConfiguration?: ToolConfigurationInput;
  /** The last part of the prompt that is cached. */
  caching?: PromptCaching;
}

export interface CountTokensInput {
  modelId: string;
  system?: string;
  messages: ChatMessageInput[];
}

interface ReplyEndDto {
  stopReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  latencyMs: number | null;
}

export interface ToolUseDto {
  name: string;
  input: unknown;
}

/** The model's answer to one Converse call, with what the prompt builder shows under it. */
export interface ConverseReplyDto extends ReplyEndDto {
  text: string;
  /** The tools that the model wants to use, with the input for each. */
  toolUses: ToolUseDto[];
  cacheReadInputTokens: number | null;
  cacheWriteInputTokens: number | null;
}

/**
 * What the playground reads of a reply while it arrives: its text in pieces, then its end or the
 * error that cut it off.
 */
export type ConverseEventDto =
  | { type: 'text'; text: string }
  | ({ type: 'end' } & ReplyEndDto)
  | { type: 'error'; error: Pick<ApiError, 'code' | 'message'> };

export interface TokenCountDto {
  inputTokens: number;
}

/**
 * The emulator's GetFoundationModel answers the summary's fields (release 1.0.533). An unknown
 * id is a 400 ValidationException, an unknown ARN or a retired model a 404.
 */
export async function getFoundationModel(
  context: BedrockContext,
  modelId: string,
): Promise<FoundationModelDto> {
  const response = await context
    .bedrock()
    .send(new GetFoundationModelCommand({ modelIdentifier: modelId }));
  if (!response.modelDetails) {
    throw new Error(`GetFoundationModel answered no details for ${modelId}.`);
  }
  return toFoundationModelDto(response.modelDetails);
}

function toMessages(messages: readonly ChatMessageInput[]): Message[] {
  return messages.map((message) => ({ role: message.role, content: [{ text: message.text }] }));
}

function toSystem(system: string | undefined): SystemContentBlock[] | undefined {
  return system?.trim() ? [{ text: system }] : undefined;
}

function toInferenceConfiguration(
  settings: InferenceSettingsInput | undefined,
): InferenceConfiguration | undefined {
  if (!settings) return undefined;
  const { temperature, topP, maxTokens, stopSequences } = settings;
  const configuration: InferenceConfiguration = {
    temperature,
    topP,
    maxTokens,
    stopSequences: stopSequences && stopSequences.length > 0 ? stopSequences : undefined,
  };
  const hasSetting = Object.values(configuration).some((value) => value !== undefined);
  return hasSetting ? configuration : undefined;
}

function textOf(content: readonly ContentBlock[]): string {
  return content.flatMap((block) => (block.text === undefined ? [] : [block.text])).join('');
}

export function toConverseReplyDto(output: ConverseCommandOutput): ConverseReplyDto {
  const content = output.output?.message?.content ?? [];
  return {
    text: textOf(content),
    toolUses: content.flatMap(({ toolUse }) =>
      toolUse ? [{ name: toolUse.name ?? '', input: toolUse.input ?? null }] : [],
    ),
    stopReason: output.stopReason ?? null,
    inputTokens: output.usage?.inputTokens ?? null,
    outputTokens: output.usage?.outputTokens ?? null,
    totalTokens: output.usage?.totalTokens ?? null,
    latencyMs: output.metrics?.latencyMs ?? null,
    cacheReadInputTokens: output.usage?.cacheReadInputTokens ?? null,
    cacheWriteInputTokens: output.usage?.cacheWriteInputTokens ?? null,
  };
}

function toConverseInput(input: ConverseInput): ConverseCommandInput {
  return {
    modelId: input.modelId,
    system: toSystem(input.system),
    messages: toMessages(input.messages),
    inferenceConfig: toInferenceConfiguration(input.inferenceConfig),
    additionalModelRequestFields: input.additionalModelRequestFields,
  };
}

/** The request with the tools of the prompt, and a cache point after each part that is cached. */
function toPromptRunInput({
  toolConfiguration,
  caching = 'NONE',
  ...input
}: PromptRunInput): ConverseCommandInput {
  const { system, messages = [], ...request } = toConverseInput(input);
  const toolConfig = toolConfiguration && toToolConfiguration(toolConfiguration);
  const cached = cachedPartsOf(caching);
  const lastIndex = messages.length - 1;
  return {
    ...request,
    system: system && withCachePoint(system, cached.SYSTEM),
    messages: messages.map((message, index) => ({
      ...message,
      content: withCachePoint(message.content ?? [], index === lastIndex && cached.MESSAGES),
    })),
    toolConfig: toolConfig && {
      ...toolConfig,
      tools: withCachePoint(toolConfig.tools, cached.TOOLS),
    },
  };
}

/**
 * The prompt builder's Run. No model runs in the emulator: every reply is the fixed text "No
 * language model runs in this emulator." (cut to maxTokens or a stop sequence), with real usage.
 * With tools it is a call of one of them instead, with an input made up from its schema.
 */
export async function converse(
  context: BedrockContext,
  input: PromptRunInput,
): Promise<ConverseReplyDto> {
  const output = await context.runtime().send(new ConverseCommand(toPromptRunInput(input)));
  return toConverseReplyDto(output);
}

async function* toConverseEvents(
  stream: AsyncIterable<ConverseStreamOutput>,
): AsyncGenerator<ConverseEventDto, void, undefined> {
  const end: ConverseEventDto = {
    type: 'end',
    stopReason: null,
    inputTokens: null,
    outputTokens: null,
    totalTokens: null,
    latencyMs: null,
  };
  try {
    for await (const { contentBlockDelta, messageStop, metadata } of stream) {
      const text = contentBlockDelta?.delta?.text;
      if (text) yield { type: 'text', text };
      if (messageStop) end.stopReason = messageStop.stopReason ?? null;
      if (metadata) {
        end.inputTokens = metadata.usage?.inputTokens ?? null;
        end.outputTokens = metadata.usage?.outputTokens ?? null;
        end.totalTokens = metadata.usage?.totalTokens ?? null;
        end.latencyMs = metadata.metrics?.latencyMs ?? null;
      }
    }
    yield end;
  } catch (error) {
    // The answer has begun, so its HTTP status can no longer tell of this
    const { code, message } = toApiError(error);
    yield { type: 'error', error: { code, message } };
  }
}

/**
 * The playground's Run. Rejects while Bedrock has not answered yet, for example for a model
 * without streaming. `signal` closes the call, also in the middle of the reply.
 */
export async function converseStream(
  context: BedrockContext,
  input: ConverseInput,
  signal: AbortSignal,
): Promise<AsyncIterable<ConverseEventDto>> {
  const { stream } = await context
    .runtime()
    .send(new ConverseStreamCommand(toConverseInput(input)), { abortSignal: signal });
  if (!stream) throw new Error(`ConverseStream answered no stream for ${input.modelId}.`);
  return toConverseEvents(stream);
}

/** The tokenizer's "Count tokens": CountTokens with a Converse body. */
export async function countTokens(
  context: BedrockContext,
  input: CountTokensInput,
): Promise<TokenCountDto> {
  const response = await context.runtime().send(
    new CountTokensCommand({
      modelId: input.modelId,
      input: {
        converse: { system: toSystem(input.system), messages: toMessages(input.messages) },
      },
    }),
  );
  return { inputTokens: response.inputTokens ?? 0 };
}
