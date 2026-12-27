import {
  CreateDataSourceCommand,
  CreateKnowledgeBaseCommand,
  type DataSource,
  type DataSourceConfiguration,
  type DataSourceSummary,
  DeleteDataSourceCommand,
  DeleteKnowledgeBaseCommand,
  GetDataSourceCommand,
  GetIngestionJobCommand,
  GetKnowledgeBaseCommand,
  type IngestionJob,
  type IngestionJobStatistics,
  type IngestionJobSummary,
  type KnowledgeBase,
  type KnowledgeBaseSummary,
  ListDataSourcesCommand,
  ListIngestionJobsCommand,
  ListKnowledgeBasesCommand,
  StartIngestionJobCommand,
  StopIngestionJobCommand,
  UpdateKnowledgeBaseCommand,
} from '@aws-sdk/client-bedrock-agent';
import type { BedrockContext } from '../bedrock-context.js';
import {
  getAgentResourceTags,
  saveAgentResourceTags,
  type SaveTagsInput,
  type TagMap,
} from '../shared/bedrock-tags.js';
import { assertLocationBucket } from '../shared/location-bucket.js';
import {
  type ChunkingSettings,
  type ParsingSettings,
  toChunkingSettings,
  toParsingSettings,
  toVectorIngestionConfiguration,
} from './ingestion-settings.js';
import {
  createVectorKnowledgeBase,
  type CreateVectorKnowledgeBaseInput,
  toVectorStoreDto,
  type VectorStoreDto,
} from './vector-store.js';

/**
 * Managed knowledge bases take only connector data sources. The emulator ingests from
 * s3Configuration and fails a data source whose connectorParameters name S3, so Playground
 * sends the bucket as s3Configuration (docs/screens/bedrock-knowledge-bases.md). The other types
 * take the S3 data source and refuse the connector.
 */
const MANAGED_CONNECTOR_TYPE = 'MANAGED_KNOWLEDGE_BASE_CONNECTOR';
const S3_ARN_PREFIX = 'arn:aws:s3:::';
const S3_URI_PREFIX = 's3://';
const RESOURCE_NOT_FOUND = 'ResourceNotFoundException';

export interface KnowledgeBaseSummaryDto {
  id: string;
  name: string;
  description: string | null;
  status: string;
  /** MANAGED, VECTOR, KENDRA or SQL; null when the knowledge base could not be read. */
  type: string | null;
  updatedAt: string | null;
  createdAt: string | null;
  arn: string | null;
  dataSourceCount: number;
  /** The latest start time among the data sources' last syncs. */
  lastSyncedAt: string | null;
  /** The failure reasons of each data source's last sync, added up; null before any sync. */
  lastSyncWarningCount: number | null;
}

export interface KnowledgeBaseDto {
  id: string;
  name: string;
  arn: string;
  description: string | null;
  status: string;
  type: string | null;
  roleArn: string | null;
  /** MANAGED (a service-managed embedding model) or CUSTOM; null for other types. */
  embeddingModelType: string | null;
  embeddingModelArn: string | null;
  /** Null for a model without a choice of dimensions, and for other types. */
  embeddingDimensions: number | null;
  /** Null for a managed knowledge base, which has no store of its own. */
  vectorStore: VectorStoreDto | null;
  createdAt: string | null;
  updatedAt: string | null;
  failureReasons: string[];
}

export interface IngestionJobStatisticsDto {
  documentsScanned: number;
  metadataDocumentsScanned: number;
  newDocumentsIndexed: number;
  modifiedDocumentsIndexed: number;
  metadataDocumentsModified: number;
  documentsDeleted: number;
  documentsFailed: number;
  documentsSkipped: number;
}

export interface IngestionJobDto {
  id: string;
  knowledgeBaseId: string;
  dataSourceId: string;
  description: string | null;
  status: string;
  startedAt: string | null;
  updatedAt: string | null;
  failureReasons: string[];
  statistics: IngestionJobStatisticsDto | null;
}

export interface DataSourceDto {
  id: string;
  knowledgeBaseId: string;
  name: string;
  description: string | null;
  status: string;
  /** For example MANAGED_KNOWLEDGE_BASE_CONNECTOR or S3. */
  type: string | null;
  /** s3://bucket/prefix of an S3-backed data source, null otherwise. */
  s3Uri: string | null;
  /** Set only for a bucket that the data source names as one of another account. */
  bucketOwnerAccountId: string | null;
  dataDeletionPolicy: string | null;
  /** Null for the default chunking. */
  chunking: ChunkingSettings | null;
  /** Null for the default parser. */
  parsing: ParsingSettings | null;
  kmsKeyArn: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  failureReasons: string[];
}

export interface DataSourceWithSyncDto extends DataSourceDto {
  latestIngestionJob: IngestionJobDto | null;
}

export interface CreateManagedKnowledgeBaseInput {
  name: string;
  description?: string;
  roleArn: string;
  tags?: Record<string, string>;
}

export type CreateKnowledgeBaseInput = {
  /**
   * The location of the data source that the form adds next. Nothing is created when its bucket
   * does not exist.
   */
  dataSourceS3Uri?: string;
} & (
  | ({ type: 'MANAGED' } & CreateManagedKnowledgeBaseInput)
  | ({ type: 'VECTOR' } & CreateVectorKnowledgeBaseInput)
);

export interface UpdateKnowledgeBaseInput {
  name?: string;
  /** An empty one removes the description. */
  description?: string;
  roleArn?: string;
}

interface NewDataSource {
  name: string;
  description?: string;
  dataDeletionPolicy?: 'DELETE' | 'RETAIN';
  chunking?: ChunkingSettings;
  parsing?: ParsingSettings;
  /** For the transient data of a sync; Bedrock uses a key of its own without it. */
  kmsKeyArn?: string;
}

/** s3Uri: s3://bucket/ or s3://bucket/prefix/; the path becomes the single inclusion prefix. */
export type CreateDataSourceInput = NewDataSource &
  ({ type: 'S3'; s3Uri: string } | { type: 'CUSTOM' });

function isoDate(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

function textOrNull(value: string | undefined): string | null {
  return value ? value : null;
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && error.name === RESOURCE_NOT_FOUND;
}

export function toKnowledgeBaseDto(knowledgeBase: KnowledgeBase): KnowledgeBaseDto {
  const configuration = knowledgeBase.knowledgeBaseConfiguration;
  const managed = configuration?.managedKnowledgeBaseConfiguration;
  const vector = configuration?.vectorKnowledgeBaseConfiguration;
  return {
    id: knowledgeBase.knowledgeBaseId ?? '',
    name: knowledgeBase.name ?? '',
    arn: knowledgeBase.knowledgeBaseArn ?? '',
    description: textOrNull(knowledgeBase.description),
    status: knowledgeBase.status ?? '',
    type: configuration?.type ?? null,
    roleArn: textOrNull(knowledgeBase.roleArn),
    embeddingModelType: managed?.embeddingModelType ?? null,
    embeddingModelArn: managed?.embeddingModelArn ?? vector?.embeddingModelArn ?? null,
    embeddingDimensions:
      vector?.embeddingModelConfiguration?.bedrockEmbeddingModelConfiguration?.dimensions ?? null,
    vectorStore: toVectorStoreDto(knowledgeBase.storageConfiguration),
    createdAt: isoDate(knowledgeBase.createdAt),
    updatedAt: isoDate(knowledgeBase.updatedAt),
    failureReasons: knowledgeBase.failureReasons ?? [],
  };
}

export function toIngestionJobStatisticsDto(
  statistics: IngestionJobStatistics,
): IngestionJobStatisticsDto {
  return {
    documentsScanned: statistics.numberOfDocumentsScanned ?? 0,
    metadataDocumentsScanned: statistics.numberOfMetadataDocumentsScanned ?? 0,
    newDocumentsIndexed: statistics.numberOfNewDocumentsIndexed ?? 0,
    modifiedDocumentsIndexed: statistics.numberOfModifiedDocumentsIndexed ?? 0,
    metadataDocumentsModified: statistics.numberOfMetadataDocumentsModified ?? 0,
    documentsDeleted: statistics.numberOfDocumentsDeleted ?? 0,
    documentsFailed: statistics.numberOfDocumentsFailed ?? 0,
    documentsSkipped: statistics.numberOfDocumentsSkipped ?? 0,
  };
}

export function toIngestionJobDto(job: IngestionJob | IngestionJobSummary): IngestionJobDto {
  return {
    id: job.ingestionJobId ?? '',
    knowledgeBaseId: job.knowledgeBaseId ?? '',
    dataSourceId: job.dataSourceId ?? '',
    description: textOrNull(job.description),
    status: job.status ?? '',
    startedAt: isoDate(job.startedAt),
    updatedAt: isoDate(job.updatedAt),
    failureReasons: 'failureReasons' in job ? (job.failureReasons ?? []) : [],
    statistics: job.statistics ? toIngestionJobStatisticsDto(job.statistics) : null,
  };
}

/** "s3://bucket/prefix" from an S3 configuration's bucket ARN and first inclusion prefix. */
export function toS3Uri(bucketArn: string | undefined, prefix: string | undefined): string | null {
  if (!bucketArn?.startsWith(S3_ARN_PREFIX)) return null;
  return `${S3_URI_PREFIX}${bucketArn.slice(S3_ARN_PREFIX.length)}/${prefix ?? ''}`;
}

/** The bucket ARN and the inclusion prefix (the path, if any) of an s3:// URI. */
export function parseS3Uri(s3Uri: string): { bucketArn: string; prefix: string | null } {
  const path = s3Uri.slice(S3_URI_PREFIX.length);
  const slashIndex = path.indexOf('/');
  const bucket = slashIndex === -1 ? path : path.slice(0, slashIndex);
  const prefix = slashIndex === -1 ? '' : path.slice(slashIndex + 1);
  return { bucketArn: `${S3_ARN_PREFIX}${bucket}`, prefix: prefix || null };
}

export function toDataSourceDto(dataSource: DataSource): DataSourceDto {
  const configuration = dataSource.dataSourceConfiguration;
  const s3Configuration = configuration?.s3Configuration;
  return {
    id: dataSource.dataSourceId ?? '',
    knowledgeBaseId: dataSource.knowledgeBaseId ?? '',
    name: dataSource.name ?? '',
    description: textOrNull(dataSource.description),
    status: dataSource.status ?? '',
    type: configuration?.type ?? null,
    s3Uri: toS3Uri(s3Configuration?.bucketArn, s3Configuration?.inclusionPrefixes?.[0]),
    bucketOwnerAccountId: s3Configuration?.bucketOwnerAccountId ?? null,
    dataDeletionPolicy: dataSource.dataDeletionPolicy ?? null,
    chunking: toChunkingSettings(dataSource.vectorIngestionConfiguration?.chunkingConfiguration),
    parsing: toParsingSettings(dataSource.vectorIngestionConfiguration?.parsingConfiguration),
    kmsKeyArn: dataSource.serverSideEncryptionConfiguration?.kmsKeyArn ?? null,
    createdAt: isoDate(dataSource.createdAt),
    updatedAt: isoDate(dataSource.updatedAt),
    failureReasons: dataSource.failureReasons ?? [],
  };
}

async function listKnowledgeBaseSummaries(
  context: BedrockContext,
): Promise<KnowledgeBaseSummary[]> {
  const summaries: KnowledgeBaseSummary[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.agent().send(new ListKnowledgeBasesCommand({ nextToken }));
    summaries.push(...(response.knowledgeBaseSummaries ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  return summaries;
}

async function listDataSourceSummaries(
  context: BedrockContext,
  knowledgeBaseId: string,
): Promise<DataSourceSummary[]> {
  const summaries: DataSourceSummary[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .agent()
      .send(new ListDataSourcesCommand({ knowledgeBaseId, nextToken }));
    summaries.push(...(response.dataSourceSummaries ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  return summaries;
}

/** One sync with its failure reasons, which ListIngestionJobs does not return. */
export async function getIngestionJob(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSourceId: string,
  ingestionJobId: string,
): Promise<IngestionJobDto> {
  const response = await context
    .agent()
    .send(new GetIngestionJobCommand({ knowledgeBaseId, dataSourceId, ingestionJobId }));
  if (!response.ingestionJob) throw new Error('GetIngestionJob returned no ingestion job.');
  return toIngestionJobDto(response.ingestionJob);
}

/** The data source's most recent sync, or null before its first one. */
async function getLatestIngestionJob(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSourceId: string,
): Promise<IngestionJobDto | null> {
  const response = await context.agent().send(
    new ListIngestionJobsCommand({
      knowledgeBaseId,
      dataSourceId,
      sortBy: { attribute: 'STARTED_AT', order: 'DESCENDING' },
      maxResults: 1,
    }),
  );
  const latestId = response.ingestionJobSummaries?.[0]?.ingestionJobId;
  return latestId ? getIngestionJob(context, knowledgeBaseId, dataSourceId, latestId) : null;
}

/**
 * The latest syncs of a knowledge base's data sources. A data source that is being deleted can
 * vanish between the list and its sync history; it no longer counts.
 */
async function listLatestIngestionJobs(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSources: DataSourceSummary[],
): Promise<IngestionJobDto[]> {
  const jobs = await Promise.all(
    dataSources.map((dataSource) =>
      getLatestIngestionJob(context, knowledgeBaseId, dataSource.dataSourceId ?? '').catch(
        (error: unknown) => {
          if (isNotFound(error)) return null;
          throw error;
        },
      ),
    ),
  );
  return jobs.filter((job): job is IngestionJobDto => job !== null);
}

export function summarizeSyncs(
  jobs: IngestionJobDto[],
): Pick<KnowledgeBaseSummaryDto, 'lastSyncedAt' | 'lastSyncWarningCount'> {
  if (jobs.length === 0) return { lastSyncedAt: null, lastSyncWarningCount: null };
  const startTimes = jobs.flatMap((job) => (job.startedAt ? [job.startedAt] : [])).sort();
  return {
    lastSyncedAt: startTimes.at(-1) ?? null,
    lastSyncWarningCount: jobs.reduce((count, job) => count + job.failureReasons.length, 0),
  };
}

async function describeKnowledgeBaseSummary(
  context: BedrockContext,
  summary: KnowledgeBaseSummary,
): Promise<KnowledgeBaseSummaryDto> {
  const knowledgeBaseId = summary.knowledgeBaseId ?? '';
  const [detail, dataSources] = await Promise.all([
    context.agent().send(new GetKnowledgeBaseCommand({ knowledgeBaseId })),
    listDataSourceSummaries(context, knowledgeBaseId),
  ]);
  const jobs = await listLatestIngestionJobs(context, knowledgeBaseId, dataSources);
  const knowledgeBase = detail.knowledgeBase;
  return {
    id: knowledgeBaseId,
    name: summary.name ?? '',
    description: textOrNull(summary.description),
    status: summary.status ?? '',
    type: knowledgeBase?.knowledgeBaseConfiguration?.type ?? null,
    updatedAt: isoDate(summary.updatedAt),
    createdAt: isoDate(knowledgeBase?.createdAt),
    arn: knowledgeBase?.knowledgeBaseArn ?? null,
    dataSourceCount: dataSources.length,
    ...summarizeSyncs(jobs),
  };
}

/**
 * Every knowledge base with what the console's list shows beyond ListKnowledgeBases: type,
 * creation time, data source count and last sync. A knowledge base deleted while the list is
 * read (it stays listed as DELETING for a few seconds) is left out.
 */
export async function listKnowledgeBases(
  context: BedrockContext,
): Promise<KnowledgeBaseSummaryDto[]> {
  const summaries = await listKnowledgeBaseSummaries(context);
  const described = await Promise.all(
    summaries.map((summary) =>
      describeKnowledgeBaseSummary(context, summary).catch((error: unknown) => {
        if (isNotFound(error)) return null;
        throw error;
      }),
    ),
  );
  return described.filter((summary): summary is KnowledgeBaseSummaryDto => summary !== null);
}

async function getKnowledgeBaseRecord(
  context: BedrockContext,
  knowledgeBaseId: string,
): Promise<KnowledgeBase> {
  const response = await context.agent().send(new GetKnowledgeBaseCommand({ knowledgeBaseId }));
  if (!response.knowledgeBase) throw new Error(`GetKnowledgeBase returned no knowledge base.`);
  return response.knowledgeBase;
}

export async function getKnowledgeBase(
  context: BedrockContext,
  knowledgeBaseId: string,
): Promise<KnowledgeBaseDto> {
  return toKnowledgeBaseDto(await getKnowledgeBaseRecord(context, knowledgeBaseId));
}

/** A managed knowledge base with a service-managed embedding model (the console's Managed KB). */
async function createManagedKnowledgeBase(
  context: BedrockContext,
  input: CreateManagedKnowledgeBaseInput,
): Promise<KnowledgeBase> {
  const hasTags = input.tags !== undefined && Object.keys(input.tags).length > 0;
  const response = await context.agent().send(
    new CreateKnowledgeBaseCommand({
      name: input.name,
      description: input.description || undefined,
      roleArn: input.roleArn,
      knowledgeBaseConfiguration: {
        type: 'MANAGED',
        managedKnowledgeBaseConfiguration: { embeddingModelType: 'MANAGED' },
      },
      tags: hasTags ? input.tags : undefined,
    }),
  );
  if (!response.knowledgeBase) throw new Error('CreateKnowledgeBase returned no knowledge base.');
  return response.knowledgeBase;
}

export async function createKnowledgeBase(
  context: BedrockContext,
  input: CreateKnowledgeBaseInput,
): Promise<KnowledgeBaseDto> {
  if (input.dataSourceS3Uri) await assertLocationBucket(context, input.dataSourceS3Uri);
  return toKnowledgeBaseDto(
    input.type === 'VECTOR'
      ? await createVectorKnowledgeBase(context, input)
      : await createManagedKnowledgeBase(context, input),
  );
}

/**
 * Changes the fields that the input names. UpdateKnowledgeBase takes the name, the role and the
 * configuration only as a whole (the type cannot change) and drops a description that is left out,
 * so the rest goes in as it is stored.
 */
export async function updateKnowledgeBase(
  context: BedrockContext,
  knowledgeBaseId: string,
  input: UpdateKnowledgeBaseInput,
): Promise<KnowledgeBaseDto> {
  const current = await getKnowledgeBaseRecord(context, knowledgeBaseId);
  const response = await context.agent().send(
    new UpdateKnowledgeBaseCommand({
      knowledgeBaseId,
      name: input.name ?? current.name,
      description: (input.description ?? current.description) || undefined,
      roleArn: input.roleArn ?? current.roleArn,
      knowledgeBaseConfiguration: current.knowledgeBaseConfiguration,
      storageConfiguration: current.storageConfiguration,
    }),
  );
  if (!response.knowledgeBase) throw new Error('UpdateKnowledgeBase returned no knowledge base.');
  return toKnowledgeBaseDto(response.knowledgeBase);
}

export async function deleteKnowledgeBase(
  context: BedrockContext,
  knowledgeBaseId: string,
): Promise<void> {
  await context.agent().send(new DeleteKnowledgeBaseCommand({ knowledgeBaseId }));
}

export async function getKnowledgeBaseTags(
  context: BedrockContext,
  knowledgeBaseId: string,
): Promise<TagMap> {
  const { knowledgeBaseArn = '' } = await getKnowledgeBaseRecord(context, knowledgeBaseId);
  return getAgentResourceTags(context.agent(), knowledgeBaseArn);
}

export async function setKnowledgeBaseTags(
  context: BedrockContext,
  knowledgeBaseId: string,
  input: SaveTagsInput,
): Promise<void> {
  const { knowledgeBaseArn = '' } = await getKnowledgeBaseRecord(context, knowledgeBaseId);
  await saveAgentResourceTags(context.agent(), knowledgeBaseArn, input);
}

export async function getDataSourceRecord(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSourceId: string,
): Promise<DataSource> {
  const response = await context
    .agent()
    .send(new GetDataSourceCommand({ knowledgeBaseId, dataSourceId }));
  if (!response.dataSource) throw new Error('GetDataSource returned no data source.');
  return response.dataSource;
}

export async function getDataSource(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSourceId: string,
): Promise<DataSourceDto> {
  return toDataSourceDto(await getDataSourceRecord(context, knowledgeBaseId, dataSourceId));
}

async function describeDataSource(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSourceId: string,
): Promise<DataSourceWithSyncDto> {
  const [dataSource, latestIngestionJob] = await Promise.all([
    getDataSourceRecord(context, knowledgeBaseId, dataSourceId),
    getLatestIngestionJob(context, knowledgeBaseId, dataSourceId),
  ]);
  return { ...toDataSourceDto(dataSource), latestIngestionJob };
}

/**
 * The knowledge base's data sources with their source location and last sync. One that
 * finishes deleting while the list is read is left out.
 */
export async function listDataSources(
  context: BedrockContext,
  knowledgeBaseId: string,
): Promise<DataSourceWithSyncDto[]> {
  const summaries = await listDataSourceSummaries(context, knowledgeBaseId);
  const described = await Promise.all(
    summaries.map((summary) =>
      describeDataSource(context, knowledgeBaseId, summary.dataSourceId ?? '').catch(
        (error: unknown) => {
          if (isNotFound(error)) return null;
          throw error;
        },
      ),
    ),
  );
  return described.filter((dataSource): dataSource is DataSourceWithSyncDto => dataSource !== null);
}

/** The configuration in the form that the type of the knowledge base takes. */
async function toDataSourceConfiguration(
  context: BedrockContext,
  knowledgeBaseId: string,
  input: CreateDataSourceInput,
): Promise<DataSourceConfiguration> {
  if (input.type === 'CUSTOM') return { type: input.type };
  const { bucketArn, prefix } = parseS3Uri(input.s3Uri);
  const s3Configuration = { bucketArn, inclusionPrefixes: prefix ? [prefix] : undefined };
  const knowledgeBase = await getKnowledgeBaseRecord(context, knowledgeBaseId);
  if (knowledgeBase.knowledgeBaseConfiguration?.type !== 'MANAGED') {
    return { type: input.type, s3Configuration };
  }
  return {
    type: MANAGED_CONNECTOR_TYPE,
    managedKnowledgeBaseConnectorConfiguration: {},
    s3Configuration,
  };
}

export async function createDataSource(
  context: BedrockContext,
  knowledgeBaseId: string,
  input: CreateDataSourceInput,
): Promise<DataSourceDto> {
  if (input.type === 'S3') await assertLocationBucket(context, input.s3Uri);
  const response = await context.agent().send(
    new CreateDataSourceCommand({
      knowledgeBaseId,
      name: input.name,
      description: input.description || undefined,
      dataDeletionPolicy: input.dataDeletionPolicy,
      dataSourceConfiguration: await toDataSourceConfiguration(context, knowledgeBaseId, input),
      vectorIngestionConfiguration: toVectorIngestionConfiguration(input),
      serverSideEncryptionConfiguration: input.kmsKeyArn
        ? { kmsKeyArn: input.kmsKeyArn }
        : undefined,
    }),
  );
  if (!response.dataSource) throw new Error('CreateDataSource returned no data source.');
  return toDataSourceDto(response.dataSource);
}

export async function deleteDataSource(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSourceId: string,
): Promise<void> {
  await context.agent().send(new DeleteDataSourceCommand({ knowledgeBaseId, dataSourceId }));
}

/**
 * Every sync of the data source, newest first. Each is read on its own for its failure reasons
 * (the console's warnings); a data source has few syncs in the emulator.
 */
export async function listIngestionJobs(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSourceId: string,
): Promise<IngestionJobDto[]> {
  const summaries: IngestionJobSummary[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.agent().send(
      new ListIngestionJobsCommand({
        knowledgeBaseId,
        dataSourceId,
        sortBy: { attribute: 'STARTED_AT', order: 'DESCENDING' },
        nextToken,
      }),
    );
    summaries.push(...(response.ingestionJobSummaries ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  return Promise.all(
    summaries.map((summary) =>
      getIngestionJob(context, knowledgeBaseId, dataSourceId, summary.ingestionJobId ?? ''),
    ),
  );
}

export async function startIngestionJob(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSourceId: string,
  description?: string,
): Promise<IngestionJobDto> {
  const response = await context.agent().send(
    new StartIngestionJobCommand({
      knowledgeBaseId,
      dataSourceId,
      description: description || undefined,
    }),
  );
  if (!response.ingestionJob) throw new Error('StartIngestionJob returned no ingestion job.');
  return toIngestionJobDto(response.ingestionJob);
}

export async function stopIngestionJob(
  context: BedrockContext,
  knowledgeBaseId: string,
  dataSourceId: string,
  ingestionJobId: string,
): Promise<IngestionJobDto> {
  const response = await context
    .agent()
    .send(new StopIngestionJobCommand({ knowledgeBaseId, dataSourceId, ingestionJobId }));
  if (!response.ingestionJob) throw new Error('StopIngestionJob returned no ingestion job.');
  return toIngestionJobDto(response.ingestionJob);
}
