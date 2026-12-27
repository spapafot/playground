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

/** A function that the model can ask the application to run. */
export interface ToolDefinition {
  name: string;
  description: string | null;
  /** The JSON schema of the input. */
  inputSchema: unknown;
  /** Null when the prompt does not say. */
  strict: boolean | null;
}

export type ToolChoice = { type: 'auto' } | { type: 'any' } | { type: 'tool'; name: string };

export interface ToolConfiguration {
  tools: ToolDefinition[];
  toolChoice: ToolChoice;
}

/** The last part of a prompt that is cached. The parts before it are cached too. */
export type PromptCaching = 'NONE' | 'TOOLS' | 'SYSTEM' | 'MESSAGES';

export interface ConverseRequest {
  /** A foundation model id or a system inference profile id. */
  modelId: string;
  system?: string;
  messages: ChatMessage[];
  /** A setting that is left out takes the model's default. */
  inferenceConfig: Partial<InferenceSettings>;
  additionalModelRequestFields?: Record<string, unknown>;
  /** Only the prompt builder sends tools and prompt caching. */
  toolConfiguration?: ToolConfiguration;
  caching?: PromptCaching;
}

/** What Bedrock says about a complete reply. */
export interface ReplyUsage {
  stopReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number | null;
}

/** A tool that the model wants the application to run. */
export interface ToolUse {
  name: string;
  input: unknown;
}

export interface ConverseReply extends ReplyUsage {
  text: string;
  toolUses: ToolUse[];
  totalTokens: number | null;
  cacheReadInputTokens: number | null;
  cacheWriteInputTokens: number | null;
}

/** One line of a reply while it arrives: a piece of its text, its end or what cut it off. */
export type ConverseEvent =
  | { type: 'text'; text: string }
  | ({ type: 'end'; totalTokens: number | null } & ReplyUsage)
  | { type: 'error'; error: { code: string; message: string } };

export interface CountTokensRequest {
  modelId: string;
  system?: string;
  messages: ChatMessage[];
}

export interface TokenCount {
  inputTokens: number;
}
