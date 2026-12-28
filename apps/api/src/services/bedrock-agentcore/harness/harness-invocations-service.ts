import {
  BedrockAgentCoreServiceException,
  type HarnessBedrockModelConfig,
  type HarnessContentBlock,
  InvokeHarnessCommand,
  type InvokeHarnessStreamOutput,
  StopRuntimeSessionCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import type { AgentCoreContext } from '../agentcore-context.js';
import { type HarnessSkillDto, toSkill } from './harness-extensions.js';
import {
  getHarnessRuntimeArn,
  type HarnessToolChanges,
  readHarness,
  toSystemPrompt,
  withToolChanges,
} from './harnesses-service.js';

const HTTP_FAILED_DEPENDENCY = 424;

export interface ToolResultInput {
  toolUseId: string;
  text: string;
}

/** What one request does in another way than the harness, which keeps its own settings. */
export interface HarnessOverrides {
  /** The whole model with its parameters: one that is left out is left to the model. */
  model?: Omit<HarnessBedrockModelConfig, 'apiFormat'> & { modelId: string };
  systemPrompt?: string;
  tools?: HarnessToolChanges;
  /** The whole list. */
  skills?: HarnessSkillDto[];
  maxIterations?: number;
  maxTokens?: number;
  timeoutSeconds?: number;
}

/** The new message only: the session keeps the conversation before it. */
export interface InvokeHarnessInput {
  sessionId: string;
  text?: string;
  /** What the tools returned that the harness asked for. */
  toolResults?: ToolResultInput[];
  overrides?: HarnessOverrides;
}

export type HarnessAnswerPartDto =
  | { type: 'TEXT'; text: string }
  /** `input` is JSON text. The caller must run the tool, unless a hook denied it (`isDenied`). */
  | { type: 'TOOL_USE'; toolUseId: string; name: string; input: string; isDenied: boolean }
  /** What a Lambda hook of the harness decided. */
  | { type: 'HOOK'; name: string; event: string; decision: string | null; reason: string | null };

export interface HarnessAnswerDto {
  parts: HarnessAnswerPartDto[];
  stopReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  latencyMs: number | null;
}

function toContent({ text, toolResults = [] }: InvokeHarnessInput): HarnessContentBlock[] {
  return [
    ...toolResults.map((result) => ({
      toolResult: {
        toolUseId: result.toolUseId,
        content: [{ text: result.text }],
        status: 'success' as const,
      },
    })),
    ...(text ? [{ text }] : []),
  ];
}

/**
 * The harness itself answers a tool request that a hook denied, and asks the model again. The
 * stream also repeats the results of the caller, whose requests are in an earlier answer.
 */
function markDenied(parts: HarnessAnswerPartDto[], toolUseId: string | undefined): void {
  const request = parts.find((part) => part.type === 'TOOL_USE' && part.toolUseId === toolUseId);
  if (request?.type === 'TOOL_USE') request.isDenied = true;
}

/** Puts the answer together from the events of the stream. */
async function readAnswer(
  stream: AsyncIterable<InvokeHarnessStreamOutput>,
): Promise<HarnessAnswerDto> {
  const answer: HarnessAnswerDto = {
    parts: [],
    stopReason: null,
    inputTokens: null,
    outputTokens: null,
    totalTokens: null,
    latencyMs: null,
  };
  let isAssistant = true;
  let part: HarnessAnswerPartDto | null = null;
  for await (const event of stream) {
    if (event.messageStart) isAssistant = event.messageStart.role === 'assistant';
    if (event.metadata) {
      answer.inputTokens = event.metadata.usage?.inputTokens ?? null;
      answer.outputTokens = event.metadata.usage?.outputTokens ?? null;
      answer.totalTokens = event.metadata.usage?.totalTokens ?? null;
      answer.latencyMs = event.metadata.metrics?.latencyMs ?? null;
    }
    if (event.hookEvent) {
      const { name, type, decision, reason } = event.hookEvent;
      answer.parts.push({
        type: 'HOOK',
        name: name ?? '',
        event: type?.toUpperCase() ?? '',
        decision: decision ?? null,
        reason: reason ?? null,
      });
    }
    if (!isAssistant) {
      markDenied(answer.parts, event.contentBlockStart?.start?.toolResult?.toolUseId);
      continue;
    }
    const toolUse = event.contentBlockStart?.start?.toolUse;
    if (toolUse) {
      part = {
        type: 'TOOL_USE',
        toolUseId: toolUse.toolUseId ?? '',
        name: toolUse.name ?? '',
        input: '',
        isDenied: false,
      };
      answer.parts.push(part);
    }
    const delta = event.contentBlockDelta?.delta;
    if (delta?.toolUse && part?.type === 'TOOL_USE') part.input += delta.toolUse.input ?? '';
    if (delta?.text !== undefined) {
      if (part?.type !== 'TEXT') {
        part = { type: 'TEXT', text: '' };
        answer.parts.push(part);
      }
      part.text += delta.text;
    }
    if (event.contentBlockStop) part = null;
    if (event.messageStop) answer.stopReason = event.messageStop.stopReason ?? null;
  }
  return answer;
}

/** An error in the stream comes after the status 200, so it has none of its own. */
function withStatus(error: unknown): unknown {
  if (!(error instanceof BedrockAgentCoreServiceException)) return error;
  if (error.$metadata.httpStatusCode) return error;
  return Object.assign(error, { $metadata: { httpStatusCode: HTTP_FAILED_DEPENDENCY } });
}

export async function invokeHarness(
  context: AgentCoreContext,
  id: string,
  input: InvokeHarnessInput,
): Promise<HarnessAnswerDto> {
  const harness = await readHarness(context, id);
  const { model, systemPrompt, tools, skills, ...limits } = input.overrides ?? {};
  try {
    // The SDK already reads the first event of the stream here, which can be an error
    const { stream } = await context.data().send(
      new InvokeHarnessCommand({
        harnessArn: harness.arn,
        runtimeSessionId: input.sessionId,
        messages: [{ role: 'user', content: toContent(input) }],
        model: model && {
          bedrockModelConfig: { apiFormat: harness.model?.bedrockModelConfig?.apiFormat, ...model },
        },
        systemPrompt: toSystemPrompt(systemPrompt),
        tools: tools && (await withToolChanges(context, harness.tools ?? [], tools)),
        skills: skills?.map(toSkill),
        ...limits,
      }),
    );
    return await readAnswer(stream ?? (async function* () {})());
  } catch (error) {
    throw withStatus(error);
  }
}

export async function endHarnessSession(
  context: AgentCoreContext,
  id: string,
  sessionId: string,
): Promise<void> {
  await context.data().send(
    new StopRuntimeSessionCommand({
      agentRuntimeArn: await getHarnessRuntimeArn(context, id),
      runtimeSessionId: sessionId,
    }),
  );
}
