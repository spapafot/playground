import type { RetrievalSettings } from '../../bedrock-types';
import { hasErrors } from '../../components/form-errors';
import type { ModelSelection } from '../../components/model-selection';
import {
  DEFAULT_RETRIEVAL_DRAFT,
  type RetrievalDraft,
  type RetrievalErrors,
  toRetrievalSettings,
  validateRetrievalDraft,
} from '../../components/retrieval-draft';
import type { Question } from '../knowledge-bases-queries';
import type { ModelStep } from '../knowledge-bases-types';

export const MAX_PROMPT_LENGTH = 4000;
const MAX_TOKENS = 65_536;

export type TestApi = 'RETRIEVE' | 'GENERATE';

/** The prompt and the inference parameters of one model call, as typed. */
export interface ModelStepDraft {
  /** Null for the prompt of Bedrock. */
  promptTemplate: string | null;
  maxTokens: string;
  stopSequences: string[];
  temperature: string;
  topP: string;
}

export interface ModelStepErrors {
  promptTemplate?: string;
  maxTokens?: string;
  temperature?: string;
  topP?: string;
}

export interface TestConfigurations {
  api: TestApi;
  model: ModelSelection | null;
  retrieval: RetrievalDraft;
  /** Off, the filter keeps its text but is not used. */
  usesManualFilters: boolean;
  generation: ModelStepDraft;
  orchestration: ModelStepDraft;
}

export interface TestConfigurationErrors {
  retrieval: RetrievalErrors;
  generation: ModelStepErrors;
  orchestration: ModelStepErrors;
}

/** The inference parameters that the console starts with. */
export const DEFAULT_INFERENCE = {
  maxTokens: '512',
  stopSequences: [],
  temperature: '0',
  topP: '0.9',
} satisfies Omit<ModelStepDraft, 'promptTemplate'>;

const DEFAULT_MODEL_STEP: ModelStepDraft = { promptTemplate: null, ...DEFAULT_INFERENCE };

export const DEFAULT_TEST_CONFIGURATIONS: TestConfigurations = {
  api: 'GENERATE',
  model: null,
  retrieval: { ...DEFAULT_RETRIEVAL_DRAFT, numberOfResults: '5' },
  usesManualFilters: false,
  generation: DEFAULT_MODEL_STEP,
  orchestration: DEFAULT_MODEL_STEP,
};

function usedRetrieval({ retrieval, usesManualFilters }: TestConfigurations): RetrievalDraft {
  if (usesManualFilters) return retrieval;
  return { ...retrieval, filterKey: '', filterOperator: null, filterValue: '' };
}

function isNumberBetween(text: string, min: number, max: number): boolean {
  const value = Number(text);
  return text.trim() !== '' && value >= min && value <= max;
}

function probabilityError(text: string): string | undefined {
  return isNumberBetween(text, 0, 1) ? undefined : 'Enter a number from 0 to 1.';
}

function promptError(prompt: string | null): string | undefined {
  if (prompt === null) return undefined;
  if (!prompt.trim()) return 'Enter a prompt or go back to the default one.';
  return prompt.trim().length > MAX_PROMPT_LENGTH
    ? 'The prompt can have up to 4,000 characters.'
    : undefined;
}

function validateModelStep(draft: ModelStepDraft): ModelStepErrors {
  const isTokenCount =
    Number.isInteger(Number(draft.maxTokens)) && isNumberBetween(draft.maxTokens, 1, MAX_TOKENS);
  return {
    promptTemplate: promptError(draft.promptTemplate),
    maxTokens: isTokenCount ? undefined : 'Enter a whole number from 1 to 65,536.',
    temperature: probabilityError(draft.temperature),
    topP: probabilityError(draft.topP),
  };
}

/** Only what the chosen API uses is checked. */
export function validateTestConfigurations(
  configurations: TestConfigurations,
): TestConfigurationErrors {
  const generates = configurations.api === 'GENERATE';
  return {
    retrieval: validateRetrievalDraft(usedRetrieval(configurations)),
    generation: generates ? validateModelStep(configurations.generation) : {},
    orchestration: generates ? validateModelStep(configurations.orchestration) : {},
  };
}

export function hasConfigurationErrors(configurations: TestConfigurations): boolean {
  return hasErrors(validateTestConfigurations(configurations));
}

function toModelStep(draft: ModelStepDraft): ModelStep {
  return {
    promptTemplate: draft.promptTemplate?.trim(),
    maxTokens: Number(draft.maxTokens),
    stopSequences: draft.stopSequences,
    temperature: Number(draft.temperature),
    topP: Number(draft.topP),
  };
}

export function toSettings(configurations: TestConfigurations): RetrievalSettings {
  return toRetrievalSettings(usedRetrieval(configurations));
}

/** Call it only on configurations without errors. */
export function toQuestion(
  query: string,
  configurations: TestConfigurations,
  sessionId: string | undefined,
): Question {
  const { api, model, generation, orchestration } = configurations;
  const settings = toSettings(configurations);
  if (api === 'RETRIEVE' || !model) return { query, settings, response: null };
  return {
    query,
    settings,
    response: {
      model,
      sessionId,
      generation: toModelStep(generation),
      orchestration: toModelStep(orchestration),
    },
  };
}

/** What "Copy configurations" puts on the clipboard. */
export function configurationsText(configurations: TestConfigurations): string {
  const { settings, response } = toQuestion('', configurations, undefined);
  return JSON.stringify(
    {
      settings,
      ...(response && {
        modelArn: response.model.invocationArn,
        generation: response.generation,
        orchestration: response.orchestration,
      }),
    },
    null,
    2,
  );
}
