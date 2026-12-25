import { GetFoundationModelCommand } from '@aws-sdk/client-bedrock';
import {
  type ContentBlock,
  ConverseCommand,
  type ConverseCommandInput,
  type ConverseCommandOutput,
  CountTokensCommand,
  type InferenceConfiguration,
  type Message,
  type SystemContentBlock,
} from '@aws-sdk/client-bedrock-runtime';
import type { BedrockContext } from '../bedrock-context.js';
import { type FoundationModelDto, toFoundationModelDto } from '../shared/shared-service.js';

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

export interface CountTokensInput {
  modelId: string;
  system?: string;
  messages: ChatMessageInput[];
}

/** The model's answer to one Converse call, with what the playground shows under it. */
export interface ConverseReplyDto {
  text: string;
  stopReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  latencyMs: number | null;
}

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
  const message = output.output?.message;
  return {
    text: message ? textOf(message.content ?? []) : '',
    stopReason: output.stopReason ?? null,
    inputTokens: output.usage?.inputTokens ?? null,
    outputTokens: output.usage?.outputTokens ?? null,
    totalTokens: output.usage?.totalTokens ?? null,
    latencyMs: output.metrics?.latencyMs ?? null,
  };
}

/**
 * The playground's Run. No model runs in the emulator: every reply is the fixed text "No
 * language model runs in this emulator." (cut to maxTokens or a stop sequence), with real usage.
 */
export async function converse(
  context: BedrockContext,
  input: ConverseInput,
): Promise<ConverseReplyDto> {
  const output = await context.runtime().send(
    new ConverseCommand({
      modelId: input.modelId,
      system: toSystem(input.system),
      messages: toMessages(input.messages),
      inferenceConfig: toInferenceConfiguration(input.inferenceConfig),
      additionalModelRequestFields: input.additionalModelRequestFields,
    }),
  );
  return toConverseReplyDto(output);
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
