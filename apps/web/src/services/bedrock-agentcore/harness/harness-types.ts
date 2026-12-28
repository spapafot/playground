import type { NetworkInput, NetworkSettings } from '../components/network-values';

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

/** Where the harness gets a skill from. */
export type HarnessSkill =
  | { type: 'S3'; uri: string }
  | {
      type: 'GIT';
      url: string;
      path: string | null;
      /** An API key of Outbound Auth, for a private repository. */
      credentialArn: string | null;
      username: string | null;
    }
  | { type: 'PATH'; path: string }
  /** The skills of AWS; without paths, all of them. */
  | { type: 'AWS'; paths: string[] };

export type HarnessHookEvent =
  'BEFORE_INVOCATION' | 'AFTER_INVOCATION' | 'BEFORE_TOOL_CALL' | 'AFTER_TOOL_CALL';

export type HookDecision = 'allow' | 'deny';

export type HarnessHookTarget =
  | {
      type: 'LAMBDA';
      arn: string;
      timeoutSeconds: number | null;
      /** What counts when the function gives no decision. */
      failureMode: HookDecision | null;
    }
  | { type: 'SNS' | 'EVENT_BRIDGE'; arn: string };

export interface HarnessHook {
  /** Unique within the harness. */
  name: string;
  event: HarnessHookEvent;
  target: HarnessHookTarget;
}

/** Of a model of Amazon Bedrock; null and empty when the harness leaves them to the model. */
export interface HarnessInference {
  temperature: number | null;
  topP: number | null;
  maxTokens: number | null;
  additionalParams: Record<string, unknown>;
}

export interface Harness extends HarnessSummary, NetworkSettings {
  roleArn: string | null;
  model: { provider: HarnessModelProvider; modelId: string } | null;
  inference: HarnessInference;
  systemPrompt: string;
  tools: HarnessTool[];
  /** The names of the tools the agent may use; "*" for every tool. */
  allowedTools: string[];
  skills: HarnessSkill[];
  hooks: HarnessHook[];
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

export interface HarnessToolChanges {
  add: HarnessToolInput[];
  /** Keys of tools. */
  remove: string[];
}

export type HarnessMemoryInput =
  { type: 'MANAGED' } | { type: 'EXISTING'; arn: string } | { type: 'DISABLED' };

interface HarnessSettingsInput {
  roleArn: string;
  modelId: string;
  systemPrompt: string;
  skills: HarnessSkill[];
  hooks: HarnessHook[];
  memory: HarnessMemoryInput;
  network: NetworkInput;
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
  tools?: HarnessToolChanges;
  /** What the form was opened with. A save is refused when it changed since. */
  loaded?: Partial<Pick<Harness, 'model' | 'systemPrompt' | 'skills' | 'hooks' | 'memory'>> & {
    network?: NetworkSettings;
  };
}

/** What one request does in another way than the harness, which keeps its own settings. */
export interface HarnessOverrides {
  /** The whole model: a parameter that is left out is left to the model. */
  model?: {
    modelId: string;
    temperature?: number;
    topP?: number;
    maxTokens?: number;
    additionalParams?: Record<string, unknown>;
  };
  systemPrompt?: string;
  tools?: HarnessToolChanges;
  skills?: HarnessSkill[];
  maxIterations?: number;
  maxTokens?: number;
  timeoutSeconds?: number;
}

export interface HarnessMessageInput {
  sessionId: string;
  text?: string;
  toolResults?: { toolUseId: string; text: string }[];
  overrides?: HarnessOverrides;
}

export type HarnessAnswerPart =
  | { type: 'TEXT'; text: string }
  /** `isDenied` when a hook denied it: the harness then answers it itself. */
  | { type: 'TOOL_USE'; toolUseId: string; name: string; input: string; isDenied: boolean }
  /** What a Lambda hook of the harness decided. */
  | { type: 'HOOK'; name: string; event: string; decision: string | null; reason: string | null };

export interface HarnessAnswer {
  parts: HarnessAnswerPart[];
  stopReason: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  latencyMs: number | null;
}
