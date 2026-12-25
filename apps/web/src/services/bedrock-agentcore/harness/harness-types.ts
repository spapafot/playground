export interface HarnessSummary {
  id: string;
  arn: string;
  name: string;
  version: string | null;
  status: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export type HarnessModelProvider = 'BEDROCK' | 'OPENAI' | 'GEMINI' | 'LITELLM';

export interface HarnessTool {
  /** Names the tool in an update: its type with the ID or the name that sets it apart. */
  key: string;
  type: string;
  name: string | null;
  /** The browser, code interpreter or gateway; null for the built-in one. */
  arn: string | null;
}

export type HarnessMemoryType = 'MANAGED' | 'EXISTING' | 'DISABLED';

export interface HarnessMemory {
  type: HarnessMemoryType;
  arn: string | null;
}

export interface Harness extends HarnessSummary {
  roleArn: string | null;
  model: { provider: HarnessModelProvider; modelId: string } | null;
  systemPrompt: string;
  tools: HarnessTool[];
  /** The names of the tools the agent may use; "*" for every tool. */
  allowedTools: string[];
  memory: HarnessMemory | null;
  maxIterations: number | null;
  maxTokens: number | null;
  timeoutSeconds: number | null;
  truncationStrategy: string | null;
  failureReason: string | null;
}

/** `id` names a browser, code interpreter or gateway; without it, the built-in tool. */
export interface HarnessToolInput {
  type: string;
  id?: string;
}

export type HarnessMemoryInput =
  { type: 'MANAGED' } | { type: 'EXISTING'; arn: string } | { type: 'DISABLED' };

interface HarnessSettingsInput {
  roleArn: string;
  modelId: string;
  systemPrompt: string;
  memory: HarnessMemoryInput;
  maxIterations: number;
  maxTokens: number;
  timeoutSeconds: number;
}

export interface CreateHarnessInput extends Omit<HarnessSettingsInput, 'maxTokens'> {
  name: string;
  maxTokens?: number;
  tools: HarnessToolInput[];
}

/** Only what the user changed. */
export interface UpdateHarnessInput extends Partial<HarnessSettingsInput> {
  tools?: { add: HarnessToolInput[]; remove: string[] };
  /** What the form was opened with. A save is refused when it changed since. */
  loaded?: { model?: Harness['model']; systemPrompt?: string; memory?: HarnessMemory | null };
}

export interface HarnessMessageInput {
  sessionId: string;
  text?: string;
  toolResults?: { toolUseId: string; text: string }[];
}

export type HarnessAnswerPart =
  | { type: 'TEXT'; text: string }
  | { type: 'TOOL_USE'; toolUseId: string; name: string; input: string };

export interface HarnessAnswer {
  parts: HarnessAnswerPart[];
  stopReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
}
