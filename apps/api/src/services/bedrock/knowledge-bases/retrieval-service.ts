import {
  type KnowledgeBaseRetrievalConfiguration,
  type KnowledgeBaseRetrievalResult,
  RetrieveAndGenerateCommand,
  RetrieveCommand,
  type RetrievalResultLocation,
} from '@aws-sdk/client-bedrock-agent-runtime';
import type { BedrockContext } from '../bedrock-context.js';
import {
  type RetrievalSettings,
  toManagedSearchConfiguration,
  toVectorSearchConfiguration,
} from '../shared/retrieval-settings.js';
import { type ModelStep, toModelStepConfiguration } from './generation-settings.js';
import { getKnowledgeBase } from './knowledge-bases-service.js';

const MANAGED_TYPE = 'MANAGED';

export interface RetrievedChunkDto {
  text: string;
  /** The S3 URI, the web address or the document ID that the text comes from. */
  source: string | null;
  /** Null for the sources of a generated response, which have no score. */
  score: number | null;
  metadata: NonNullable<KnowledgeBaseRetrievalResult['metadata']>;
}

export interface GeneratedResponseDto {
  /** Send it with the next question to go on with the conversation. */
  sessionId: string;
  text: string;
  /** In the order of the response: a part of its text with the chunks that it rests on. */
  citations: Array<{ text: string; sources: RetrievedChunkDto[] }>;
}

export interface RetrieveInput {
  query: string;
  settings?: RetrievalSettings;
}

export interface GenerateResponseInput extends RetrieveInput {
  modelArn: string;
  sessionId?: string;
  /** How the model writes the response. */
  generation?: ModelStep;
  /** How the model turns the question and the conversation into the query. */
  orchestration?: ModelStep;
}

function toSource(location: RetrievalResultLocation | undefined): string | null {
  return (
    location?.s3Location?.uri ??
    location?.webLocation?.url ??
    location?.customDocumentLocation?.id ??
    null
  );
}

function toRetrievedChunkDto(chunk: Partial<KnowledgeBaseRetrievalResult>): RetrievedChunkDto {
  return {
    text: chunk.content?.text ?? '',
    source: toSource(chunk.location),
    score: chunk.score ?? null,
    metadata: chunk.metadata ?? {},
  };
}

/** A managed knowledge base and one with its own vector store take different settings. */
async function toRetrievalConfiguration(
  context: BedrockContext,
  knowledgeBaseId: string,
  settings: RetrievalSettings = {},
): Promise<KnowledgeBaseRetrievalConfiguration> {
  const { type } = await getKnowledgeBase(context, knowledgeBaseId);
  return type === MANAGED_TYPE
    ? { managedSearchConfiguration: toManagedSearchConfiguration(settings) }
    : { vectorSearchConfiguration: toVectorSearchConfiguration(settings) };
}

/** The chunks that match a question best, the best one first. */
export async function retrieveChunks(
  context: BedrockContext,
  knowledgeBaseId: string,
  { query, settings }: RetrieveInput,
): Promise<RetrievedChunkDto[]> {
  const { retrievalResults } = await context.agentRuntime().send(
    new RetrieveCommand({
      knowledgeBaseId,
      retrievalQuery: { text: query },
      retrievalConfiguration: await toRetrievalConfiguration(context, knowledgeBaseId, settings),
    }),
  );
  return (retrievalResults ?? []).map(toRetrievedChunkDto);
}

export async function generateResponse(
  context: BedrockContext,
  knowledgeBaseId: string,
  { query, settings, modelArn, sessionId, generation, orchestration }: GenerateResponseInput,
): Promise<GeneratedResponseDto> {
  const response = await context.agentRuntime().send(
    new RetrieveAndGenerateCommand({
      sessionId,
      input: { text: query },
      retrieveAndGenerateConfiguration: {
        type: 'KNOWLEDGE_BASE',
        knowledgeBaseConfiguration: {
          knowledgeBaseId,
          modelArn,
          retrievalConfiguration: await toRetrievalConfiguration(
            context,
            knowledgeBaseId,
            settings,
          ),
          generationConfiguration: generation && toModelStepConfiguration(generation),
          orchestrationConfiguration: orchestration && toModelStepConfiguration(orchestration),
        },
      },
    }),
  );
  return {
    sessionId: response.sessionId ?? '',
    text: response.output?.text ?? '',
    citations: (response.citations ?? []).map(({ generatedResponsePart, retrievedReferences }) => ({
      text: generatedResponsePart?.textResponsePart?.text ?? '',
      sources: (retrievedReferences ?? []).map(toRetrievedChunkDto),
    })),
  };
}
