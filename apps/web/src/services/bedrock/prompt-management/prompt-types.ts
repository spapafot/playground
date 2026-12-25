/** Shapes of the prompt routes (apps/api/src/services/bedrock/prompt-management). */

export interface PromptSummary {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  /** DRAFT or a version number. */
  version: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PromptMessage {
  role: string;
  text: string;
}

export interface PromptTemplate {
  type: string;
  system: string;
  messages: PromptMessage[];
  variables: string[];
  /** Content other than text, such as images, which the builder cannot change. */
  hasOtherContent: boolean;
}

export type JsonObject = Record<string, unknown>;

export interface Prompt extends PromptSummary {
  kmsKeyArn: string | null;
  modelId: string | null;
  agentArn: string | null;
  /** Null until the first save in the prompt builder. */
  template: PromptTemplate | null;
  temperature: number | null;
  topP: number | null;
  maxTokens: number | null;
  stopSequences: string[];
  additionalModelRequestFields: JsonObject | null;
  toolNames: string[];
}

export interface CreatePromptInput {
  name: string;
  description?: string;
  kmsKeyArn?: string;
  tags?: Record<string, string>;
}

/** The parts of a prompt that a save replaces as a whole. */
export interface PromptParts {
  template: Pick<PromptTemplate, 'system' | 'messages'> | null;
  additionalModelRequestFields: JsonObject | null;
}

/** A field that is left out stays as it is. Null removes an inference setting. */
export interface PromptChanges {
  name?: string;
  description?: string;
  modelId?: string;
  template?: Pick<PromptTemplate, 'system' | 'messages'>;
  temperature?: number | null;
  topP?: number | null;
  maxTokens?: number | null;
  stopSequences?: string[];
  additionalModelRequestFields?: JsonObject | null;
}

export interface UpdatePromptInput extends PromptChanges {
  loaded?: PromptParts;
}
