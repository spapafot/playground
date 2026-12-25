import { request } from '../../../api/client';
import { BEDROCK_API_PATH } from '../bedrock-api';
import type { SaveTagsInput } from '../bedrock-types';
import type {
  CreateDataSourceInput,
  CreateKnowledgeBaseInput,
  DataSource,
  DataSourceWithSync,
  GeneratedResponse,
  GenerateResponseInput,
  IngestionJob,
  KnowledgeBase,
  KnowledgeBaseSummary,
  RetrievedChunk,
  RetrieveInput,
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

export function deleteDataSource(knowledgeBaseId: string, dataSourceId: string): Promise<void> {
  return request<void>(dataSourcePath(knowledgeBaseId, dataSourceId), { method: 'DELETE' });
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

export async function generateResponse(
  knowledgeBaseId: string,
  input: GenerateResponseInput,
): Promise<GeneratedResponse> {
  const path = `${knowledgeBasePath(knowledgeBaseId)}/retrieve-and-generate`;
  return (await request<{ response: GeneratedResponse }>(path, { method: 'POST', body: input }))
    .response;
}
