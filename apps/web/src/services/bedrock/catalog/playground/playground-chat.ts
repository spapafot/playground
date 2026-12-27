import { catalogApi } from '../catalog-api';
import type { ChatMessage, ConverseRequest, ReplyUsage } from '../catalog-types';
import type { ModelSelection } from '../../components/model-selection';
import {
  DEFAULT_PLAYGROUND_SETTINGS,
  type PlaygroundSettingsForm,
  toInferenceSettings,
} from './playground-settings';

/** What a reply holds so far, and how it ended. */
interface ReplyState {
  text: string;
  status: 'running' | 'complete' | 'stopped' | 'failed';
  /** Why the reply failed. */
  errorMessage: string | null;
  /** Null until the reply is complete. */
  usage: ReplyUsage | null;
}

/** A prompt and its reply. */
export interface ChatTurn {
  id: number;
  prompt: string;
  /** The chat can go on with another model, so each turn names its own. */
  modelName: string;
  reply: ReplyState;
}

/** One chat with its model and configurations. Compare mode shows two or three of them. */
export interface PlaygroundChat {
  id: number;
  selection: ModelSelection | null;
  settings: PlaygroundSettingsForm;
  isConfigurationOpen: boolean;
  turns: ChatTurn[];
}

export const RUNNING_REPLY: ReplyState = {
  text: '',
  status: 'running',
  errorMessage: null,
  usage: null,
};

export function emptyChat(id: number): PlaygroundChat {
  return {
    id,
    selection: null,
    settings: DEFAULT_PLAYGROUND_SETTINGS,
    isConfigurationOpen: false,
    turns: [],
  };
}

export function isChatRunning({ turns }: PlaygroundChat): boolean {
  return turns.some(({ reply }) => reply.status === 'running');
}

export function lastUsage({ turns }: PlaygroundChat): ReplyUsage | null {
  return turns.flatMap(({ reply }) => reply.usage ?? []).at(-1) ?? null;
}

/** The text of a reply, and what ended it early. */
function replyText({ text, status, errorMessage }: ReplyState): string {
  if (status === 'stopped') return `${text} [Stopped]`.trim();
  if (status === 'failed') return `${text} [Failed: ${errorMessage ?? ''}]`.trim();
  return text;
}

/** The chat as plain text, for "Copy playground chat/text". */
export function transcriptText({ turns }: PlaygroundChat): string {
  return turns
    .flatMap(({ prompt, modelName, reply }) => [
      `User: ${prompt}`,
      `${modelName}: ${replyText(reply)}`,
    ])
    .join('\n\n');
}

export function toConverseRequest(
  { turns, settings }: PlaygroundChat,
  { invocationId }: ModelSelection,
  prompt: string,
): ConverseRequest {
  // Converse refuses an empty message, so a turn whose reply holds no text is left out
  const history = turns
    .filter(({ reply }) => reply.text.trim() !== '')
    .flatMap((turn): ChatMessage[] => [
      { role: 'user', text: turn.prompt },
      { role: 'assistant', text: turn.reply.text },
    ]);
  return {
    modelId: invocationId,
    system: settings.systemPrompt.trim() ? settings.systemPrompt : undefined,
    messages: [...history, { role: 'user', text: prompt }],
    inferenceConfig: toInferenceSettings(settings),
  };
}

/** Reads a reply to its end. `onText` gets the whole text so far, each time some of it arrives. */
export async function readReply(
  request: ConverseRequest,
  signal: AbortSignal,
  onText: (text: string) => void,
): Promise<ReplyState> {
  let text = '';
  const failed = (errorMessage: string): ReplyState => ({
    text,
    status: 'failed',
    errorMessage,
    usage: null,
  });
  try {
    for await (const event of catalogApi.converseStream(request, signal)) {
      if (event.type === 'error') return failed(event.error.message);
      if (event.type === 'end') {
        const { stopReason, inputTokens, outputTokens, latencyMs } = event;
        const usage = { stopReason, inputTokens, outputTokens, latencyMs };
        return { text, status: 'complete', errorMessage: null, usage };
      }
      text += event.text;
      onText(text);
    }
    return failed('The reply ended before it was complete.');
  } catch (error) {
    if (signal.aborted) return { text, status: 'stopped', errorMessage: null, usage: null };
    return failed(error instanceof Error ? error.message : String(error));
  }
}
