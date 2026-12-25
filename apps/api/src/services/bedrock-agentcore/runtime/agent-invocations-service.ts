import {
  InvokeAgentRuntimeCommand,
  StopRuntimeSessionCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import type { AgentCoreContext } from '../agentcore-context.js';
import { getAgentRuntime } from './agent-runtimes-service.js';

const JSON_MEDIA_TYPE = 'application/json';
const TEXT_MEDIA_TYPE = /^(text\/|application\/([\w.+-]+\+)?(json|xml|x-ndjson)\b)/i;

export interface InvokeAgentInput {
  endpoint: string;
  sessionId: string;
  /** The JSON text that the agent's code receives. */
  payload: string;
}

export interface AgentAnswerDto {
  sessionId: string;
  contentType: string | null;
  sizeInBytes: number;
  /** Null for an answer that is no text, such as an image. */
  text: string | null;
}

/**
 * The whole answer at once: a stream that the agent sends is read to its end first. `signal` ends
 * the call to the emulator when nobody waits for the answer any more.
 */
export async function invokeAgent(
  context: AgentCoreContext,
  id: string,
  input: InvokeAgentInput,
  signal?: AbortSignal,
): Promise<AgentAnswerDto> {
  const { arn } = await getAgentRuntime(context, id);
  const answer = await context.data().send(
    new InvokeAgentRuntimeCommand({
      agentRuntimeArn: arn,
      qualifier: input.endpoint,
      runtimeSessionId: input.sessionId,
      contentType: JSON_MEDIA_TYPE,
      payload: new TextEncoder().encode(input.payload),
    }),
    { abortSignal: signal },
  );
  const bytes = (await answer.response?.transformToByteArray()) ?? new Uint8Array();
  const isText = !answer.contentType || TEXT_MEDIA_TYPE.test(answer.contentType);
  return {
    sessionId: answer.runtimeSessionId ?? input.sessionId,
    contentType: answer.contentType ?? null,
    sizeInBytes: bytes.length,
    text: isText ? new TextDecoder().decode(bytes) : null,
  };
}

export async function endAgentSession(
  context: AgentCoreContext,
  id: string,
  sessionId: string,
  endpoint: string,
): Promise<void> {
  const { arn } = await getAgentRuntime(context, id);
  await context.data().send(
    new StopRuntimeSessionCommand({
      agentRuntimeArn: arn,
      runtimeSessionId: sessionId,
      qualifier: endpoint,
    }),
  );
}
