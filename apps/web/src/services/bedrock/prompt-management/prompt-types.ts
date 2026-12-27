import type { PromptCaching, ToolConfiguration } from '../catalog/catalog-types';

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
  toolConfiguration: ToolConfiguration;
  caching: PromptCaching;
}

export interface CreatePromptInput {
  name: string;
  description?: string;
  kmsKeyArn?: string;
  tags?: Record<string, string>;
}

/** The model or agent of a prompt with the settings that are chosen for it. */
export type PromptSettings = Pick<
  Prompt,
  | 'modelId'
  | 'agentArn'
  | 'temperature'
  | 'topP'
  | 'maxTokens'
  | 'stopSequences'
  | 'additionalModelRequestFields'
>;

/** The parts of a prompt that a save replaces as a whole. */
export interface PromptParts {
  template: Pick<PromptTemplate, 'system' | 'messages'> | null;
  settings: PromptSettings;
  toolConfiguration: ToolConfiguration;
  caching: PromptCaching;
}

/** A field that is left out stays as it is. */
export interface PromptChanges {
  name?: string;
  description?: string;
  template?: Pick<PromptTemplate, 'system' | 'messages'>;
  settings?: PromptSettings;
  toolConfiguration?: ToolConfiguration;
  caching?: PromptCaching;
}

export interface UpdatePromptInput extends PromptChanges {
  loaded?: PromptParts;
}
