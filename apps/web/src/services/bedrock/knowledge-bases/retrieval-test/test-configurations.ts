import type { RetrievalSettings } from '../../bedrock-types';
import { hasErrors } from '../../components/form-errors';
import type { ModelSelection } from '../../components/model-selection';
import {
  DEFAULT_RETRIEVAL_DRAFT,
  MAX_SOURCE_CHUNKS,
  type RetrievalDraft,
  type RetrievalErrors,
  toRetrievalSettings,
  validateRetrievalDraft,
} from '../../components/retrieval-draft';
import type { Question } from '../knowledge-bases-queries';
import type { ModelStep } from '../knowledge-bases-types';
import { conversationMessages, type Exchange, lastSessionId } from './exchange';

export const MAX_PROMPT_LENGTH = 4000;
const MAX_TOKENS = 65_536;

/** The console tests up to 5 together. */
export const MAX_KNOWLEDGE_BASES = 5;
const MAX_AGENTIC_SOURCE_CHUNKS = 10;

export type TestApi = Question['api'];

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

/** How one Knowledge Base is searched. */
export interface SearchDraft {
  retrieval: RetrievalDraft;
  /** Off, the filter keeps its text but is not used. */
  usesManualFilters: boolean;
}

export interface AddedKnowledgeBase extends SearchDraft {
  id: string;
  name: string;
}

export interface TestConfigurations extends SearchDraft {
  api: TestApi;
  model: ModelSelection | null;
  /** Used by agentic retrieval only, the one API that searches several Knowledge Bases. */
  added: AddedKnowledgeBase[];
  generation: ModelStepDraft;
  orchestration: ModelStepDraft;
}

export interface TestConfigurationErrors {
  retrieval: RetrievalErrors;
  /** By the ID of the Knowledge Base. */
  added: Record<string, RetrievalErrors>;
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

export const DEFAULT_SEARCH: SearchDraft = {
  retrieval: { ...DEFAULT_RETRIEVAL_DRAFT, numberOfResults: '5' },
  usesManualFilters: false,
};

/** Only a managed Knowledge Base takes agentic retrieval, and it takes no standard generation. */
export function defaultTestConfigurations(isManaged: boolean): TestConfigurations {
  return {
    ...DEFAULT_SEARCH,
    api: isManaged ? 'AGENTIC_GENERATE' : 'GENERATE',
    model: null,
    added: [],
    generation: DEFAULT_MODEL_STEP,
    orchestration: DEFAULT_MODEL_STEP,
  };
}

export function isAgentic(api: TestApi): boolean {
  return api === 'AGENTIC_GENERATE' || api === 'AGENTIC_RETRIEVE';
}

export function maxSourceChunks(api: TestApi): number {
  return isAgentic(api) ? MAX_AGENTIC_SOURCE_CHUNKS : MAX_SOURCE_CHUNKS;
}

/** The Knowledge Bases that the chosen API searches next to the one of the page. */
export function usedKnowledgeBases({ api, added }: TestConfigurations): AddedKnowledgeBase[] {
  return isAgentic(api) ? added : [];
}

function usedRetrieval({ retrieval, usesManualFilters }: SearchDraft): RetrievalDraft {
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
  const maxChunks = maxSourceChunks(configurations.api);
  return {
    retrieval: validateRetrievalDraft(usedRetrieval(configurations), maxChunks),
    added: Object.fromEntries(
      usedKnowledgeBases(configurations).map((knowledgeBase) => [
        knowledgeBase.id,
        validateRetrievalDraft(usedRetrieval(knowledgeBase), maxChunks),
      ]),
    ),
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

function toSettings(search: SearchDraft): RetrievalSettings {
  return toRetrievalSettings(usedRetrieval(search));
}

/** Whether everything is chosen that the API needs. Agentic retrieval has a model of its own. */
export function canAsk({ api, model }: TestConfigurations): boolean {
  return api !== 'GENERATE' || model !== null;
}

/** Call it only on configurations without errors that can be asked. */
export function toQuestion(
  query: string,
  configurations: TestConfigurations,
  exchanges: readonly Exchange[],
): Question {
  const { api, model, generation, orchestration } = configurations;
  const search = { query, settings: toSettings(configurations) };
  if (api === 'AGENTIC_GENERATE' || api === 'AGENTIC_RETRIEVE') {
    return {
      ...search,
      api,
      model,
      history: conversationMessages(exchanges),
      added: usedKnowledgeBases(configurations).map((knowledgeBase) => ({
        id: knowledgeBase.id,
        name: knowledgeBase.name,
        settings: toSettings(knowledgeBase),
      })),
    };
  }
  if (api === 'RETRIEVE' || !model) return { ...search, api: 'RETRIEVE' };
  return {
    ...search,
    api,
    model,
    sessionId: lastSessionId(exchanges),
    generation: toModelStep(generation),
    orchestration: toModelStep(orchestration),
  };
}

/** What "Copy configurations" puts on the clipboard. */
export function configurationsText(configurations: TestConfigurations): string {
  const { api, model, generation, orchestration } = configurations;
  const added = usedKnowledgeBases(configurations);
  return JSON.stringify(
    {
      api,
      settings: toSettings(configurations),
      ...(added.length > 0 && {
        addedKnowledgeBases: added.map((knowledgeBase) => ({
          id: knowledgeBase.id,
          settings: toSettings(knowledgeBase),
        })),
      }),
      ...(api !== 'RETRIEVE' && { modelArn: model?.invocationArn }),
      ...(api === 'GENERATE' && {
        generation: toModelStep(generation),
        orchestration: toModelStep(orchestration),
      }),
    },
    null,
    2,
  );
}
