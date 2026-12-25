import {
  type HarnessContentBlock,
  InvokeHarnessCommand,
  type InvokeHarnessStreamOutput,
  StopRuntimeSessionCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import type { AgentCoreContext } from '../agentcore-context.js';
import { getHarness, getHarnessRuntimeArn } from './harnesses-service.js';

const HTTP_FAILED_DEPENDENCY = 424;

export interface ToolResultInput {
  toolUseId: string;
  text: string;
}

/** The new message only: the session keeps the conversation before it. */
export interface InvokeHarnessInput {
  sessionId: string;
  text?: string;
  /** What the tools returned that the harness asked for. */
  toolResults?: ToolResultInput[];
}

export type HarnessAnswerPartDto =
  | { type: 'TEXT'; text: string }
  /** A tool that the caller must run; `input` is its JSON text. */
  | { type: 'TOOL_USE'; toolUseId: string; name: string; input: string };

export interface HarnessAnswerDto {
  parts: HarnessAnswerPartDto[];
  stopReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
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

/** Puts the answer together from the events of the stream, which also repeats the tool results. */
async function readAnswer(
  stream: AsyncIterable<InvokeHarnessStreamOutput>,
): Promise<HarnessAnswerDto> {
  const answer: HarnessAnswerDto = {
    parts: [],
    stopReason: null,
    inputTokens: null,
    outputTokens: null,
  };
  let isAssistant = true;
  let part: HarnessAnswerPartDto | null = null;
  for await (const event of stream) {
    if (event.messageStart) isAssistant = event.messageStart.role === 'assistant';
    if (event.metadata) {
      answer.inputTokens = event.metadata.usage?.inputTokens ?? null;
      answer.outputTokens = event.metadata.usage?.outputTokens ?? null;
    }
    if (!isAssistant) continue;
    const toolUse = event.contentBlockStart?.start?.toolUse;
    if (toolUse) {
      part = {
        type: 'TOOL_USE',
        toolUseId: toolUse.toolUseId ?? '',
        name: toolUse.name ?? '',
        input: '',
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
  const candidate = error as { $metadata?: { httpStatusCode?: number } };
  if (!(error instanceof Error) || candidate.$metadata?.httpStatusCode) return error;
  return Object.assign(error, { $metadata: { httpStatusCode: HTTP_FAILED_DEPENDENCY } });
}

export async function invokeHarness(
  context: AgentCoreContext,
  id: string,
  input: InvokeHarnessInput,
): Promise<HarnessAnswerDto> {
  const { arn } = await getHarness(context, id);
  const { stream } = await context.data().send(
    new InvokeHarnessCommand({
      harnessArn: arn,
      runtimeSessionId: input.sessionId,
      messages: [{ role: 'user', content: toContent(input) }],
    }),
  );
  try {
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
