import type { RetrievalSettings } from '../bedrock-types';

/** Shapes the knowledge-bases routes return (apps/api/src/services/bedrock/knowledge-bases). */

export interface KnowledgeBaseSummary {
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

export interface VectorStore {
  /** S3_VECTORS, or a store that Playground does not create, such as OPENSEARCH_SERVERLESS. */
  type: string;
  vectorBucketName: string | null;
  indexName: string | null;
}

export type ChunkingSettings =
  | { strategy: 'FIXED_SIZE'; maxTokens: number; overlapPercentage: number }
  | {
      strategy: 'HIERARCHICAL';
      maxParentTokens: number;
      maxChildTokens: number;
      overlapTokens: number;
    }
  | {
      strategy: 'SEMANTIC';
      maxTokens: number;
      bufferSize: number;
      breakpointThreshold: number;
    }
  | { strategy: 'NONE' };

export type ParsingSettings =
  | { strategy: 'BEDROCK_DATA_AUTOMATION' }
  | { strategy: 'BEDROCK_FOUNDATION_MODEL'; modelArn: string; prompt?: string };

export type DataDeletionPolicy = 'DELETE' | 'RETAIN';

export interface KnowledgeBase {
  id: string;
  name: string;
  arn: string;
  description: string | null;
  status: string;
  type: string | null;
  roleArn: string | null;
  embeddingModelType: string | null;
  embeddingModelArn: string | null;
  embeddingDimensions: number | null;
  /** Null for a managed knowledge base, which has no store of its own. */
  vectorStore: VectorStore | null;
  createdAt: string | null;
  updatedAt: string | null;
  failureReasons: string[];
}

export interface IngestionJobStatistics {
  documentsScanned: number;
  metadataDocumentsScanned: number;
  newDocumentsIndexed: number;
  modifiedDocumentsIndexed: number;
  metadataDocumentsModified: number;
  documentsDeleted: number;
  documentsFailed: number;
  documentsSkipped: number;
}

export interface IngestionJob {
  id: string;
  knowledgeBaseId: string;
  dataSourceId: string;
  description: string | null;
  status: string;
  startedAt: string | null;
  updatedAt: string | null;
  failureReasons: string[];
  statistics: IngestionJobStatistics | null;
}

export interface DataSource {
  id: string;
  knowledgeBaseId: string;
  name: string;
  description: string | null;
  status: string;
  type: string | null;
  s3Uri: string | null;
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

export interface DataSourceWithSync extends DataSource {
  latestIngestionJob: IngestionJob | null;
}

interface NewKnowledgeBase {
  name: string;
  description?: string;
  roleArn: string;
  tags?: Record<string, string>;
}

export type VectorStoreInput =
  | { method: 'QUICK_CREATE'; dimension: number; kmsKeyArn?: string }
  | { method: 'EXISTING'; indexArn: string };

export type CreateKnowledgeBaseInput =
  | ({ type: 'MANAGED' } & NewKnowledgeBase)
  | ({
      type: 'VECTOR';
      embeddingModelArn: string;
      /** Only for a model with a choice of dimensions. */
      embeddingDimensions?: number;
      vectorStore: VectorStoreInput;
    } & NewKnowledgeBase);

/** Only what the user changed. An empty description removes it. */
export type UpdateKnowledgeBaseInput = Partial<Record<'name' | 'description' | 'roleArn', string>>;

export interface CreateDataSourceInput {
  name: string;
  description?: string;
  s3Uri: string;
  dataDeletionPolicy?: DataDeletionPolicy;
  chunking?: ChunkingSettings;
  parsing?: ParsingSettings;
  kmsKeyArn?: string;
}

/** A passage that a query found. */
export interface RetrievedChunk {
  text: string;
  /** The S3 URI, the web address or the document ID that the text comes from. */
  source: string | null;
  score: number | null;
  metadata: Record<string, unknown>;
}

export interface GeneratedResponse {
  sessionId: string;
  text: string;
  /** In the order of the response. */
  citations: Array<{ text: string; sources: RetrievedChunk[] }>;
}

export interface RetrieveInput {
  query: string;
  settings: RetrievalSettings;
}

export interface GenerateResponseInput extends RetrieveInput {
  modelArn: string;
  sessionId?: string;
}
