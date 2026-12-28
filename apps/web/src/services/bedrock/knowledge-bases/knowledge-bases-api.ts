import { request } from '../../../api/client';
import { BEDROCK_API_PATH } from '../bedrock-api';
import type { SaveTagsInput } from '../bedrock-types';
import type {
  AgenticAnswer,
  AgenticRetrieveInput,
  CreateDataSourceInput,
  CreateKnowledgeBaseInput,
  DataSource,
  DataSourceWithSync,
  DeleteDocumentsInput,
  GeneratedResponse,
  GenerateResponseInput,
  IngestionJob,
  KnowledgeBase,
  KnowledgeBaseDocument,
  KnowledgeBaseSummary,
  NewDocument,
  RetrievedChunk,
  RetrieveInput,
  UpdateDataSourceInput,
  UpdateKnowledgeBaseInput,
} from './knowledge-bases-types';

const KNOWLEDGE_BASES_API_PATH = `${BEDROCK_API_PATH}/knowledge-bases`;

function knowledgeBasePath(knowledgeBaseId: string): string {
  return `${KNOWLEDGE_BASES_API_PATH}/${encodeURIComponent(knowledgeBaseId)}`;
}

function dataSourcePath(knowledgeBaseId: string, dataSourceId: string): string {
  return `${knowledgeBasePath(knowledgeBaseId)}/data-sources/${encodeURIComponent(dataSourceId)}`;
}

export async function listKnowledgeBases(): Promise<KnowledgeBaseSummary[]> {
  return (await request<{ knowledgeBases: KnowledgeBaseSummary[] }>(KNOWLEDGE_BASES_API_PATH))
    .knowledgeBases;
}

export async function getKnowledgeBase(knowledgeBaseId: string): Promise<KnowledgeBase> {
  return (await request<{ knowledgeBase: KnowledgeBase }>(knowledgeBasePath(knowledgeBaseId)))
    .knowledgeBase;
}

export async function createKnowledgeBase(input: CreateKnowledgeBaseInput): Promise<KnowledgeBase> {
  const response = await request<{ knowledgeBase: KnowledgeBase }>(KNOWLEDGE_BASES_API_PATH, {
    method: 'POST',
    body: input,
  });
  return response.knowledgeBase;
}

export async function updateKnowledgeBase(
  knowledgeBaseId: string,
  input: UpdateKnowledgeBaseInput,
): Promise<KnowledgeBase> {
  const response = await request<{ knowledgeBase: KnowledgeBase }>(
    knowledgeBasePath(knowledgeBaseId),
    { method: 'PATCH', body: input },
  );
  return response.knowledgeBase;
}

export function deleteKnowledgeBase(knowledgeBaseId: string): Promise<void> {
  return request<void>(knowledgeBasePath(knowledgeBaseId), { method: 'DELETE' });
}

export async function getKnowledgeBaseTags(
  knowledgeBaseId: string,
): Promise<Record<string, string>> {
  return (
    await request<{ tags: Record<string, string> }>(`${knowledgeBasePath(knowledgeBaseId)}/tags`)
  ).tags;
}

export function setKnowledgeBaseTags(knowledgeBaseId: string, input: SaveTagsInput): Promise<void> {
  return request<void>(`${knowledgeBasePath(knowledgeBaseId)}/tags`, {
    method: 'PUT',
    body: input,
  });
}

export async function listDataSources(knowledgeBaseId: string): Promise<DataSourceWithSync[]> {
  return (
    await request<{ dataSources: DataSourceWithSync[] }>(
      `${knowledgeBasePath(knowledgeBaseId)}/data-sources`,
    )
  ).dataSources;
}

export async function getDataSource(
  knowledgeBaseId: string,
  dataSourceId: string,
): Promise<DataSource> {
  return (await request<{ dataSource: DataSource }>(dataSourcePath(knowledgeBaseId, dataSourceId)))
    .dataSource;
}

export async function createDataSource(
  knowledgeBaseId: string,
  input: CreateDataSourceInput,
): Promise<DataSource> {
  const response = await request<{ dataSource: DataSource }>(
    `${knowledgeBasePath(knowledgeBaseId)}/data-sources`,
    { method: 'POST', body: input },
  );
  return response.dataSource;
}

export async function updateDataSource(
  knowledgeBaseId: string,
  dataSourceId: string,
  input: UpdateDataSourceInput,
): Promise<DataSource> {
  const response = await request<{ dataSource: DataSource }>(
    dataSourcePath(knowledgeBaseId, dataSourceId),
    { method: 'PATCH', body: input },
  );
  return response.dataSource;
}

export function deleteDataSource(knowledgeBaseId: string, dataSourceId: string): Promise<void> {
  return request<void>(dataSourcePath(knowledgeBaseId, dataSourceId), { method: 'DELETE' });
}

function documentsPath(knowledgeBaseId: string, dataSourceId: string): string {
  return `${dataSourcePath(knowledgeBaseId, dataSourceId)}/documents`;
}

export async function listDocuments(
  knowledgeBaseId: string,
  dataSourceId: string,
): Promise<KnowledgeBaseDocument[]> {
  return (
    await request<{ documents: KnowledgeBaseDocument[] }>(
      documentsPath(knowledgeBaseId, dataSourceId),
    )
  ).documents;
}

export async function addDocuments(
  knowledgeBaseId: string,
  dataSourceId: string,
  documents: NewDocument[],
): Promise<KnowledgeBaseDocument[]> {
  const response = await request<{ documents: KnowledgeBaseDocument[] }>(
    documentsPath(knowledgeBaseId, dataSourceId),
    { method: 'POST', body: { documents } },
  );
  return response.documents;
}

export function deleteDocuments(
  knowledgeBaseId: string,
  dataSourceId: string,
  input: DeleteDocumentsInput,
): Promise<void> {
  return request<void>(`${documentsPath(knowledgeBaseId, dataSourceId)}/delete`, {
    method: 'POST',
    body: input,
  });
}

export async function listIngestionJobs(
  knowledgeBaseId: string,
  dataSourceId: string,
): Promise<IngestionJob[]> {
  return (
    await request<{ ingestionJobs: IngestionJob[] }>(
      `${dataSourcePath(knowledgeBaseId, dataSourceId)}/ingestion-jobs`,
    )
  ).ingestionJobs;
}

export async function startIngestionJob(
  knowledgeBaseId: string,
  dataSourceId: string,
): Promise<IngestionJob> {
  const response = await request<{ ingestionJob: IngestionJob }>(
    `${dataSourcePath(knowledgeBaseId, dataSourceId)}/ingestion-jobs`,
    { method: 'POST', body: {} },
  );
  return response.ingestionJob;
}

export async function stopIngestionJob(
  knowledgeBaseId: string,
  dataSourceId: string,
  ingestionJobId: string,
): Promise<IngestionJob> {
  const response = await request<{ ingestionJob: IngestionJob }>(
    `${dataSourcePath(knowledgeBaseId, dataSourceId)}/ingestion-jobs/${encodeURIComponent(ingestionJobId)}/stop`,
    { method: 'POST', body: {} },
  );
  return response.ingestionJob;
}

export async function retrieveChunks(
  knowledgeBaseId: string,
  input: RetrieveInput,
): Promise<RetrievedChunk[]> {
  const path = `${knowledgeBasePath(knowledgeBaseId)}/retrieve`;
  return (await request<{ chunks: RetrievedChunk[] }>(path, { method: 'POST', body: input }))
    .chunks;
}

export async function retrieveWithAgent(input: AgenticRetrieveInput): Promise<AgenticAnswer> {
  const path = `${KNOWLEDGE_BASES_API_PATH}/agentic-retrieve`;
  return (await request<{ answer: AgenticAnswer }>(path, { method: 'POST', body: input })).answer;
}

export async function generateResponse(
  knowledgeBaseId: string,
  input: GenerateResponseInput,
): Promise<GeneratedResponse> {
  const path = `${knowledgeBasePath(knowledgeBaseId)}/retrieve-and-generate`;
  return (await request<{ response: GeneratedResponse }>(path, { method: 'POST', body: input }))
    .response;
}
