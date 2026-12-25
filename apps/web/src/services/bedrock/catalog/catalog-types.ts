/** Shapes the catalog routes take and return (apps/api/src/services/bedrock/catalog). */

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  text: string;
}

export interface InferenceSettings {
  temperature: number;
  topP: number;
  maxTokens: number;
  stopSequences: string[];
}

export interface ConverseRequest {
  /** A foundation model id or a system inference profile id. */
  modelId: string;
  system?: string;
  messages: ChatMessage[];
  /** A setting that is left out takes the model's default. */
  inferenceConfig: Partial<InferenceSettings>;
  additionalModelRequestFields?: Record<string, unknown>;
}

/** What Bedrock says about a complete reply. */
export interface ReplyUsage {
  stopReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number | null;
}

export interface ConverseReply extends ReplyUsage {
  text: string;
  totalTokens: number | null;
}

/** One line of a reply while it arrives: a piece of its text, its end or what cut it off. */
export type ConverseEvent =
  | { type: 'text'; text: string }
  | ({ type: 'end' } & Omit<ConverseReply, 'text'>)
  | { type: 'error'; error: { code: string; message: string } };

export interface CountTokensRequest {
  modelId: string;
  system?: string;
  messages: ChatMessage[];
}

export interface TokenCount {
  inputTokens: number;
}
