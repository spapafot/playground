import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQueries,
  useQuery,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { bedrockKeys, useBedrockMutation } from '../bedrock-queries';
import type { SaveTagsInput } from '../bedrock-types';
import type { ModelSelection } from '../components/model-selection';
import {
  addDocuments,
  createDataSource,
  createKnowledgeBase,
  deleteDataSource,
  deleteDocuments,
  deleteKnowledgeBase,
  generateResponse,
  getDataSource,
  getKnowledgeBase,
  getKnowledgeBaseTags,
  listDataSources,
  listDocuments,
  listIngestionJobs,
  listKnowledgeBases,
  retrieveChunks,
  retrieveWithAgent,
  setKnowledgeBaseTags,
  startIngestionJob,
  stopIngestionJob,
  updateDataSource,
  updateKnowledgeBase,
} from './knowledge-bases-api';
import {
  isDataSourceTransitional,
  isDocumentIndexed,
  isDocumentTransitional,
  isKnowledgeBaseTransitional,
  isSyncRunning,
  TRANSITIONAL_REFRESH_MS,
} from './knowledge-bases-format';
import type {
  AgenticMessage,
  CreateDataSourceInput,
  CreateKnowledgeBaseInput,
  DataSource,
  DataSourceWithSync,
  DeleteDocumentsInput,
  GenerateResponseInput,
  IngestionJob,
  KnowledgeBase,
  KnowledgeBaseDocument,
  KnowledgeBaseSummary,
  NewDocument,
  RetrieveInput,
  UpdateDataSourceInput,
  UpdateKnowledgeBaseInput,
} from './knowledge-bases-types';
import type { AddedSearch, Exchange } from './retrieval-test/exchange';

const AREA = 'knowledge-bases';

/** Every key sits under ['bedrock', 'knowledge-bases']; one knowledge base's under its id. */
export const knowledgeBasesKeys = {
  all: bedrockKeys.area(AREA),
  list: [...bedrockKeys.area(AREA), 'list'] as const,
  knowledgeBase: (knowledgeBaseId: string) => bedrockKeys.resource(AREA, knowledgeBaseId),
  tags: (knowledgeBaseId: string) =>
    [...bedrockKeys.resource(AREA, knowledgeBaseId), 'tags'] as const,
  dataSources: (knowledgeBaseId: string) =>
    [...bedrockKeys.resource(AREA, knowledgeBaseId), 'data-sources'] as const,
  dataSource: (knowledgeBaseId: string, dataSourceId: string) =>
    [...bedrockKeys.resource(AREA, knowledgeBaseId), 'data-sources', dataSourceId] as const,
  ingestionJobs: (knowledgeBaseId: string, dataSourceId: string) =>
    [
      ...bedrockKeys.resource(AREA, knowledgeBaseId),
      'data-sources',
      dataSourceId,
      'ingestion-jobs',
    ] as const,
  documents: (knowledgeBaseId: string, dataSourceId: string) =>
    [
      ...bedrockKeys.resource(AREA, knowledgeBaseId),
      'data-sources',
      dataSourceId,
      'documents',
    ] as const,
};

function refreshWhile(isChanging: boolean): number | false {
  return isChanging ? TRANSITIONAL_REFRESH_MS : false;
}

export function useKnowledgeBases(): UseQueryResult<KnowledgeBaseSummary[], ApiError> {
  return useQuery<KnowledgeBaseSummary[], ApiError>({
    queryKey: knowledgeBasesKeys.list,
    queryFn: listKnowledgeBases,
    refetchInterval: ({ state }) =>
      refreshWhile(
        (state.data ?? []).some((knowledgeBase) =>
          isKnowledgeBaseTransitional(knowledgeBase.status),
        ),
      ),
  });
}

export function useKnowledgeBase(knowledgeBaseId: string): UseQueryResult<KnowledgeBase, ApiError> {
  return useQuery<KnowledgeBase, ApiError>({
    queryKey: knowledgeBasesKeys.knowledgeBase(knowledgeBaseId),
    queryFn: () => getKnowledgeBase(knowledgeBaseId),
    refetchInterval: ({ state }) =>
      refreshWhile(state.data !== undefined && isKnowledgeBaseTransitional(state.data.status)),
  });
}

export function useKnowledgeBaseTags(
  knowledgeBaseId: string,
): UseQueryResult<Record<string, string>, ApiError> {
  return useQuery<Record<string, string>, ApiError>({
    queryKey: knowledgeBasesKeys.tags(knowledgeBaseId),
    queryFn: () => getKnowledgeBaseTags(knowledgeBaseId),
  });
}

export function useDataSources(
  knowledgeBaseId: string,
): UseQueryResult<DataSourceWithSync[], ApiError> {
  return useQuery<DataSourceWithSync[], ApiError>({
    queryKey: knowledgeBasesKeys.dataSources(knowledgeBaseId),
    queryFn: () => listDataSources(knowledgeBaseId),
    refetchInterval: ({ state }) =>
      refreshWhile(
        (state.data ?? []).some(
          (dataSource) =>
            isDataSourceTransitional(dataSource.status) ||
            isSyncRunning(dataSource.latestIngestionJob),
        ),
      ),
  });
}

export function useDataSource(
  knowledgeBaseId: string,
  dataSourceId: string,
): UseQueryResult<DataSource, ApiError> {
  return useQuery<DataSource, ApiError>({
    queryKey: knowledgeBasesKeys.dataSource(knowledgeBaseId, dataSourceId),
    queryFn: () => getDataSource(knowledgeBaseId, dataSourceId),
    refetchInterval: ({ state }) =>
      refreshWhile(state.data !== undefined && isDataSourceTransitional(state.data.status)),
  });
}

export function useIngestionJobs(
  knowledgeBaseId: string,
  dataSourceId: string,
): UseQueryResult<IngestionJob[], ApiError> {
  return useQuery<IngestionJob[], ApiError>({
    queryKey: knowledgeBasesKeys.ingestionJobs(knowledgeBaseId, dataSourceId),
    queryFn: () => listIngestionJobs(knowledgeBaseId, dataSourceId),
    refetchInterval: ({ state }) => refreshWhile((state.data ?? []).some(isSyncRunning)),
  });
}

function documentsQuery(
  knowledgeBaseId: string,
  dataSourceId: string,
  latestSync: IngestionJob | null,
) {
  return queryOptions<KnowledgeBaseDocument[], ApiError>({
    queryKey: [
      ...knowledgeBasesKeys.documents(knowledgeBaseId, dataSourceId),
      latestSync?.id,
      latestSync?.status,
    ],
    queryFn: () => listDocuments(knowledgeBaseId, dataSourceId),
    placeholderData: keepPreviousData,
    refetchInterval: ({ state }) => refreshWhile((state.data ?? []).some(isDocumentTransitional)),
  });
}

/** The documents of a data source. A sync changes them, so they are read again after each one. */
export function useDocuments(
  knowledgeBaseId: string,
  dataSourceId: string,
  latestSync: IngestionJob | null = null,
): UseQueryResult<KnowledgeBaseDocument[], ApiError> {
  return useQuery(documentsQuery(knowledgeBaseId, dataSourceId, latestSync));
}

/**
 * Whether a search can find anything, which the console asks for before a test. True when the data
 * sources or the documents can't be read, so that a fault there does not block the test. Undefined
 * while they load.
 */
export function useHasDocuments(
  knowledgeBaseId: string,
  dataSources: UseQueryResult<DataSourceWithSync[], ApiError>,
): boolean | undefined {
  const documents = useQueries({
    queries: (dataSources.data ?? []).map(({ id, latestIngestionJob }) =>
      documentsQuery(knowledgeBaseId, id, latestIngestionJob),
    ),
    combine: (results) => ({
      isFound: results.some(({ data, isError }) => isError || (data ?? []).some(isDocumentIndexed)),
      isPending: results.some(({ isPending }) => isPending),
    }),
  });
  if (dataSources.isError || documents.isFound) return true;
  return dataSources.isPending || documents.isPending ? undefined : false;
}

export function useCreateKnowledgeBase() {
  return useBedrockMutation(
    (input: CreateKnowledgeBaseInput) => createKnowledgeBase(input),
    () => [knowledgeBasesKeys.all],
  );
}

export function useUpdateKnowledgeBase() {
  return useBedrockMutation(
    ({ knowledgeBaseId, input }: { knowledgeBaseId: string; input: UpdateKnowledgeBaseInput }) =>
      updateKnowledgeBase(knowledgeBaseId, input),
    () => [knowledgeBasesKeys.all],
  );
}

/** Deletes several at once from the list; the details page passes one. */
export function useDeleteKnowledgeBases() {
  return useBedrockMutation(
    async (knowledgeBaseIds: string[]) => {
      await Promise.all(
        knowledgeBaseIds.map((knowledgeBaseId) => deleteKnowledgeBase(knowledgeBaseId)),
      );
    },
    () => [knowledgeBasesKeys.all],
    (knowledgeBaseIds) => knowledgeBaseIds.map(knowledgeBasesKeys.knowledgeBase),
  );
}

export function useSetKnowledgeBaseTags(knowledgeBaseId: string) {
  return useBedrockMutation(
    (input: SaveTagsInput) => setKnowledgeBaseTags(knowledgeBaseId, input),
    () => [knowledgeBasesKeys.tags(knowledgeBaseId)],
  );
}

export function useCreateDataSource() {
  return useBedrockMutation(
    ({ knowledgeBaseId, input }: { knowledgeBaseId: string; input: CreateDataSourceInput }) =>
      createDataSource(knowledgeBaseId, input),
    ({ knowledgeBaseId }) => [
      knowledgeBasesKeys.dataSources(knowledgeBaseId),
      knowledgeBasesKeys.list,
    ],
  );
}

interface DataSourceVariables {
  knowledgeBaseId: string;
  dataSourceId: string;
}

export function useUpdateDataSource() {
  return useBedrockMutation(
    ({
      knowledgeBaseId,
      dataSourceId,
      input,
    }: DataSourceVariables & { input: UpdateDataSourceInput }) =>
      updateDataSource(knowledgeBaseId, dataSourceId, input),
    ({ knowledgeBaseId }) => [knowledgeBasesKeys.dataSources(knowledgeBaseId)],
  );
}

export function useDeleteDataSource() {
  return useBedrockMutation(
    ({ knowledgeBaseId, dataSourceId }: DataSourceVariables) =>
      deleteDataSource(knowledgeBaseId, dataSourceId),
    ({ knowledgeBaseId }) => [
      knowledgeBasesKeys.dataSources(knowledgeBaseId),
      knowledgeBasesKeys.list,
    ],
    ({ knowledgeBaseId, dataSourceId }) => [
      knowledgeBasesKeys.dataSource(knowledgeBaseId, dataSourceId),
    ],
  );
}

/** `readDocuments` reads the chosen files, so it runs with the request. */
export function useAddDocuments() {
  return useBedrockMutation(
    async ({
      knowledgeBaseId,
      dataSourceId,
      readDocuments,
    }: DataSourceVariables & { readDocuments: () => Promise<NewDocument[]> }) =>
      addDocuments(knowledgeBaseId, dataSourceId, await readDocuments()),
    ({ knowledgeBaseId, dataSourceId }) => [
      knowledgeBasesKeys.documents(knowledgeBaseId, dataSourceId),
    ],
  );
}

export function useDeleteDocuments() {
  return useBedrockMutation(
    ({ knowledgeBaseId, dataSourceId, ...input }: DataSourceVariables & DeleteDocumentsInput) =>
      deleteDocuments(knowledgeBaseId, dataSourceId, input),
    ({ knowledgeBaseId, dataSourceId }) => [
      knowledgeBasesKeys.documents(knowledgeBaseId, dataSourceId),
    ],
  );
}

function syncKeys({ knowledgeBaseId, dataSourceId }: DataSourceVariables) {
  return [
    knowledgeBasesKeys.dataSources(knowledgeBaseId),
    knowledgeBasesKeys.ingestionJobs(knowledgeBaseId, dataSourceId),
    knowledgeBasesKeys.list,
  ];
}

export function useStartIngestionJob() {
  return useBedrockMutation(
    ({ knowledgeBaseId, dataSourceId }: DataSourceVariables) =>
      startIngestionJob(knowledgeBaseId, dataSourceId),
    syncKeys,
  );
}

export function useStopIngestionJob() {
  return useBedrockMutation(
    ({
      knowledgeBaseId,
      dataSourceId,
      ingestionJobId,
    }: DataSourceVariables & { ingestionJobId: string }) =>
      stopIngestionJob(knowledgeBaseId, dataSourceId, ingestionJobId),
    syncKeys,
  );
}

export type Question = RetrieveInput &
  (
    | { api: 'RETRIEVE' }
    | (Pick<GenerateResponseInput, 'generation' | 'orchestration' | 'sessionId'> & {
        api: 'GENERATE';
        model: ModelSelection;
      })
    | {
        api: 'AGENTIC_GENERATE' | 'AGENTIC_RETRIEVE';
        /** Null for the model of Bedrock. */
        model: ModelSelection | null;
        /** What was said before the question. */
        history: AgenticMessage[];
        /** Searched together with the Knowledge Base of the page. */
        added: AddedSearch[];
      }
  );

async function askAgent(
  knowledgeBaseId: string,
  question: Extract<Question, { api: 'AGENTIC_GENERATE' | 'AGENTIC_RETRIEVE' }>,
): Promise<Exchange['answer']> {
  const { query, settings, api, model, history, added } = question;
  const { steps, chunks, response } = await retrieveWithAgent({
    messages: [...history, { role: 'user', text: query }],
    knowledgeBases: [
      { id: knowledgeBaseId, settings },
      ...added.map(({ id, settings: addedSettings }) => ({ id, settings: addedSettings })),
    ],
    generatesResponse: api === 'AGENTIC_GENERATE',
    modelArn: model?.invocationArn,
  });
  if (!response) return { kind: 'chunks', chunks, steps };
  const modelName = model?.model.modelName ?? 'Bedrock-managed model';
  return { kind: 'response', modelName, response, steps };
}

/** Asks a Knowledge Base. It changes nothing, so no query is refreshed. */
export function useAskKnowledgeBase(knowledgeBaseId: string) {
  return useMutation<Exchange['answer'], ApiError, Question>({
    mutationFn: async (question) => {
      const { query, settings } = question;
      if (question.api === 'RETRIEVE') {
        const chunks = await retrieveChunks(knowledgeBaseId, { query, settings });
        return { kind: 'chunks', chunks };
      }
      if (question.api !== 'GENERATE') return askAgent(knowledgeBaseId, question);
      const { model, sessionId, generation, orchestration } = question;
      return {
        kind: 'response',
        modelName: model.model.modelName,
        response: await generateResponse(knowledgeBaseId, {
          query,
          settings,
          modelArn: model.invocationArn,
          sessionId,
          generation,
          orchestration,
        }),
      };
    },
  });
}
