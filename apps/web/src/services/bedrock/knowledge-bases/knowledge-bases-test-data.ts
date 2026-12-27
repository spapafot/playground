import { errorBody } from '../../../test/test-utils';
import type {
  DataSource,
  DataSourceWithSync,
  IngestionJob,
  KnowledgeBase,
  KnowledgeBaseDocument,
  KnowledgeBaseSummary,
  VectorStore,
} from './knowledge-bases-types';

export const KB_ID = 'KB12345678';
export const DS_ID = 'DS12345678';
export const JOB_ID = 'JOB1234567';
export const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-bedrock-knowledge-role';
export const KB_API = '/api/bedrock/knowledge-bases';
export const KB_DETAIL_API = `${KB_API}/${KB_ID}`;
export const DATA_SOURCES_API = `${KB_DETAIL_API}/data-sources`;
export const DATA_SOURCE_API = `${DATA_SOURCES_API}/${DS_ID}`;
export const INGESTION_JOBS_API = `${DATA_SOURCE_API}/ingestion-jobs`;
export const DOCUMENTS_API = `${DATA_SOURCE_API}/documents`;

export const COLLECTION_ARN = 'arn:aws:aoss:us-east-1:000000000000:collection/abc123';

export const OPEN_SEARCH_STORE: VectorStore = {
  type: 'OPENSEARCH_SERVERLESS',
  vectorBucketName: null,
  indexName: 'lc-index',
  collectionArn: COLLECTION_ARN,
  fieldMapping: { vectorField: 'embeddings', textField: 'text', metadataField: 'metadata' },
};

export const NO_BUCKET_MESSAGE = 'The bucket lc-dosc does not exist.';
/** The API's answer to `s3://lc-dosc/...`. */
export const NO_BUCKET_RESPONSE = {
  status: 400,
  body: errorBody('NoSuchLocationBucket', NO_BUCKET_MESSAGE),
};

export function knowledgeBaseSummary(
  overrides: Partial<KnowledgeBaseSummary> = {},
): KnowledgeBaseSummary {
  return {
    id: KB_ID,
    name: 'lc-kb',
    description: null,
    status: 'ACTIVE',
    type: 'MANAGED',
    updatedAt: '2026-11-20T10:05:00.000Z',
    createdAt: '2026-11-20T10:00:00.000Z',
    arn: `arn:aws:bedrock:us-east-1:000000000000:knowledge-base/${KB_ID}`,
    dataSourceCount: 1,
    lastSyncedAt: '2026-11-20T10:10:00.000Z',
    lastSyncWarningCount: 0,
    ...overrides,
  };
}

export function knowledgeBase(overrides: Partial<KnowledgeBase> = {}): KnowledgeBase {
  return {
    id: KB_ID,
    name: 'lc-kb',
    arn: `arn:aws:bedrock:us-east-1:000000000000:knowledge-base/${KB_ID}`,
    description: 'HR documents',
    status: 'ACTIVE',
    type: 'MANAGED',
    roleArn: ROLE_ARN,
    embeddingModelType: 'MANAGED',
    embeddingModelArn: null,
    embeddingDimensions: null,
    vectorStore: null,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:05:00.000Z',
    failureReasons: [],
    ...overrides,
  };
}

export function ingestionJob(overrides: Partial<IngestionJob> = {}): IngestionJob {
  return {
    id: JOB_ID,
    knowledgeBaseId: KB_ID,
    dataSourceId: DS_ID,
    description: null,
    status: 'COMPLETE',
    startedAt: '2026-11-20T10:10:00.000Z',
    updatedAt: '2026-11-20T10:10:01.000Z',
    failureReasons: [],
    statistics: {
      documentsScanned: 3,
      metadataDocumentsScanned: 1,
      newDocumentsIndexed: 2,
      modifiedDocumentsIndexed: 0,
      metadataDocumentsModified: 0,
      documentsDeleted: 0,
      documentsFailed: 1,
      documentsSkipped: 0,
    },
    ...overrides,
  };
}

/** A sync that found no files and deleted what earlier syncs added. */
export function emptyIngestionJob(documentsDeleted: number): IngestionJob {
  const { statistics, ...job } = ingestionJob();
  return {
    ...job,
    statistics: statistics && {
      ...statistics,
      documentsScanned: 0,
      newDocumentsIndexed: 0,
      documentsDeleted,
      documentsFailed: 0,
    },
  };
}

export function knowledgeBaseDocument(
  overrides: Partial<KnowledgeBaseDocument> = {},
): KnowledgeBaseDocument {
  return {
    id: 'faq',
    status: 'INDEXED',
    statusReason: null,
    updatedAt: '2026-12-27T10:00:00.000Z',
    ...overrides,
  };
}

export function dataSource(overrides: Partial<DataSource> = {}): DataSource {
  return {
    id: DS_ID,
    knowledgeBaseId: KB_ID,
    name: 'lc-kb-data-source',
    description: null,
    status: 'AVAILABLE',
    type: 'MANAGED_KNOWLEDGE_BASE_CONNECTOR',
    s3Uri: 's3://lc-docs/docs/',
    bucketOwnerAccountId: null,
    dataDeletionPolicy: 'DELETE',
    chunking: null,
    parsing: null,
    kmsKeyArn: null,
    createdAt: '2026-11-20T10:01:00.000Z',
    updatedAt: '2026-11-20T10:01:00.000Z',
    failureReasons: [],
    ...overrides,
  };
}

export function dataSourceWithSync(
  overrides: Partial<DataSourceWithSync> = {},
): DataSourceWithSync {
  return { ...dataSource(), latestIngestionJob: ingestionJob(), ...overrides };
}
