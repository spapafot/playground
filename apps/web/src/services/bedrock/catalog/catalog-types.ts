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

export interface ConverseReply {
  text: string;
  stopReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  latencyMs: number | null;
}

export interface CountTokensRequest {
  modelId: string;
  system?: string;
  messages: ChatMessage[];
}

export interface TokenCount {
  inputTokens: number;
}
