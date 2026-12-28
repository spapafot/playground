import {
  type AgenticRetrieveCitation,
  type AgenticRetrieveResultItem,
  AgenticRetrieveStreamCommand,
  type AgenticRetrieveStreamResponseOutput,
  type AgenticRetrieveTraceEventAttributes,
  BedrockAgentRuntimeServiceException,
} from '@aws-sdk/client-bedrock-agent-runtime';
import type { BedrockContext } from '../bedrock-context.js';
import {
  type RetrievalSettings,
  toManagedSearchConfiguration,
} from '../shared/retrieval-settings.js';
import type { GeneratedResponseDto, RetrievedChunkDto } from './retrieval-service.js';

const HTTP_FAILED_DEPENDENCY = 424;
/** The metadata key with the S3 URI or the ID of the document. */
const DOCUMENT_ID_KEY = '_document_id';

export interface AgenticRetrievalInput {
  /** The whole conversation; the last message is the question. */
  messages: Array<{ role: 'user' | 'assistant'; text: string }>;
  knowledgeBases: Array<{ id: string; settings?: RetrievalSettings }>;
  generatesResponse: boolean;
  /** Bedrock takes a model of its own without it. */
  modelArn?: string;
}

export interface AgenticStepDto {
  step: string;
  status: string;
  message: string;
  /** What the step searched for. */
  queries: string[];
}

export interface AgenticChunkDto extends RetrievedChunkDto {
  knowledgeBaseId: string | null;
}

export interface AgenticAnswerDto {
  steps: AgenticStepDto[];
  chunks: AgenticChunkDto[];
  /** Null when only the chunks were asked for. */
  response: Pick<GeneratedResponseDto, 'text' | 'citations'> | null;
}

function toStepDto(attributes: Partial<AgenticRetrieveTraceEventAttributes>): AgenticStepDto {
  const queries = (attributes.actions ?? []).flatMap(
    ({ retrieve }) => retrieve?.inputQuery?.text ?? [],
  );
  return {
    step: attributes.step ?? '',
    status: attributes.status ?? '',
    message: attributes.message ?? '',
    queries,
  };
}

function toChunkDto({
  content,
  metadata = {},
  sourceRetriever,
}: AgenticRetrieveResultItem): AgenticChunkDto {
  const documentId = metadata[DOCUMENT_ID_KEY];
  return {
    text: content?.text ?? '',
    source: typeof documentId === 'string' ? documentId : null,
    score: null,
    metadata,
    knowledgeBaseId: sourceRetriever?.identifier ?? null,
  };
}

/** The indexes count whole characters, so an emoji counts once. */
function toCitationDto(
  { startIndex = 0, endIndex = 0, references }: AgenticRetrieveCitation,
  characters: readonly string[],
  chunks: readonly AgenticChunkDto[],
): GeneratedResponseDto['citations'][number] {
  return {
    text: characters.slice(startIndex, endIndex).join(''),
    sources: (references ?? []).flatMap(({ resultIndex }) =>
      resultIndex === undefined ? [] : (chunks[resultIndex] ?? []),
    ),
  };
}

/** Puts the answer together from the events of the stream. */
async function readAnswer(
  stream: AsyncIterable<AgenticRetrieveStreamResponseOutput>,
): Promise<AgenticAnswerDto> {
  const answer: AgenticAnswerDto = { steps: [], chunks: [], response: null };
  for await (const { traceEvent, result } of stream) {
    if (traceEvent?.attributes) answer.steps.push(toStepDto(traceEvent.attributes));
    if (!result) continue;
    const chunks = (result.results ?? []).map(toChunkDto);
    answer.chunks = chunks;
    if (!result.generatedResponse) continue;
    const { answer: text = '', citations = [] } = result.generatedResponse;
    const characters = [...text];
    answer.response = {
      text,
      citations: citations.map((citation) => toCitationDto(citation, characters, chunks)),
    };
  }
  return answer;
}

/** An error in the stream comes after the status 200, so it has none of its own. */
function withStatus(error: unknown): unknown {
  if (!(error instanceof BedrockAgentRuntimeServiceException)) return error;
  if (error.$metadata.httpStatusCode) return error;
  return Object.assign(error, { $metadata: { httpStatusCode: HTTP_FAILED_DEPENDENCY } });
}

/** Lets a model plan the search of one or more managed knowledge bases. */
export async function retrieveWithAgent(
  context: BedrockContext,
  { messages, knowledgeBases, generatesResponse, modelArn }: AgenticRetrievalInput,
): Promise<AgenticAnswerDto> {
  try {
    const { stream } = await context.agentRuntime().send(
      new AgenticRetrieveStreamCommand({
        messages: messages.map(({ role, text }) => ({ role, content: { text } })),
        retrievers: knowledgeBases.map(({ id, settings = {} }) => {
          const { numberOfResults, filter } = toManagedSearchConfiguration(settings);
          return {
            configuration: {
              knowledgeBase: {
                knowledgeBaseId: id,
                retrievalOverrides: { maxNumberOfResults: numberOfResults, filter },
              },
            },
          };
        }),
        agenticRetrieveConfiguration: modelArn
          ? {
              foundationModelType: 'CUSTOM',
              foundationModelConfiguration: {
                type: 'BEDROCK_FOUNDATION_MODEL',
                bedrockFoundationModelConfiguration: { modelConfiguration: { modelArn } },
              },
            }
          : { foundationModelType: 'MANAGED' },
        generateResponse: generatesResponse,
      }),
    );
    return await readAnswer(stream ?? (async function* () {})());
  } catch (error) {
    throw withStatus(error);
  }
}
