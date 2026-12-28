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
  /** S3_VECTORS, OPENSEARCH_SERVERLESS, or a store that Playground can't connect to. */
  type: string;
  vectorBucketName: string | null;
  indexName: string | null;
  /** The collection of OpenSearch Serverless, and the fields of its index. */
  collectionArn: string | null;
  fieldMapping: { vectorField: string; textField: string; metadataField: string } | null;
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
  | { strategy: 'BEDROCK_DATA_AUTOMATION' | 'MULTI_MODAL_EMBEDDINGS' | 'SMART_PARSING' }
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

export interface DataSourceWithSync extends DataSource {
  latestIngestionJob: IngestionJob | null;
}

interface NewKnowledgeBase {
  name: string;
  description?: string;
  roleArn: string;
  tags?: Record<string, string>;
  /** Of the data source that comes next. Nothing is created when its bucket does not exist. */
  dataSourceS3Uri?: string;
}

export type VectorStoreInput =
  | { method: 'QUICK_CREATE'; dimension: number; kmsKeyArn?: string }
  | { method: 'EXISTING'; indexArn: string }
  | {
      method: 'OPENSEARCH_SERVERLESS';
      collectionArn: string;
      indexName: string;
      vectorField: string;
      textField: string;
      metadataField: string;
    };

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

interface NewDataSource {
  name: string;
  description?: string;
  dataDeletionPolicy?: DataDeletionPolicy;
  chunking?: ChunkingSettings;
  parsing?: ParsingSettings;
  kmsKeyArn?: string;
}

export type CreateDataSourceInput =
  ({ type: 'S3'; s3Uri: string } & NewDataSource) | ({ type: 'CUSTOM' } & NewDataSource);

/** Only what the user changed. An empty description removes it. */
export interface UpdateDataSourceInput {
  name?: string;
  description?: string;
  s3Uri?: string;
  dataDeletionPolicy?: DataDeletionPolicy;
  /** Null for the default parser. */
  parsing?: ParsingSettings | null;
  /** Null for the key of Bedrock. */
  kmsKeyArn?: string | null;
  /** What the form was opened with, for the settings with parts that belong together. */
  loaded?: Partial<Pick<DataSource, 's3Uri' | 'parsing'>>;
}

/** A document of a data source whose Knowledge Base has a vector store. */
export interface KnowledgeBaseDocument {
  /** The identifier of a custom document, or the S3 URI of a file. */
  id: string;
  status: string;
  statusReason: string | null;
  updatedAt: string | null;
}

/** Without an ID it is a document of an Amazon S3 data source, which its URI identifies. */
export type NewDocument =
  | { source: 'TEXT'; id: string; text: string }
  | { source: 'FILE'; id: string; mimeType: string; contentBase64: string }
  | { source: 'S3'; id?: string; s3Uri: string };

export interface DeleteDocumentsInput {
  dataSourceType: 'CUSTOM' | 'S3';
  ids: string[];
}

/** A passage that a query found. */
export interface RetrievedChunk {
  text: string;
  /** The S3 URI, the web address or the document ID that the text comes from. */
  source: string | null;
  score: number | null;
  metadata: Record<string, unknown>;
  /** Set by agentic retrieval, which can search more than one Knowledge Base. */
  knowledgeBaseId?: string | null;
}

export interface GeneratedResponse {
  /** Not set by agentic retrieval, which takes the whole conversation each time. */
  sessionId?: string;
  text: string;
  /** In the order of the response. */
  citations: Array<{ text: string; sources: RetrievedChunk[] }>;
}

export interface RetrieveInput {
  query: string;
  settings: RetrievalSettings;
}

export interface AgenticMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface AgenticRetrieveInput {
  messages: AgenticMessage[];
  knowledgeBases: Array<{ id: string; settings: RetrievalSettings }>;
  generatesResponse: boolean;
  /** Bedrock takes a model of its own without it. */
  modelArn?: string;
}

/** One step of the agent that plans the search. */
export interface AgenticStep {
  step: string;
  status: string;
  message: string;
  queries: string[];
}

export interface AgenticAnswer {
  steps: AgenticStep[];
  chunks: RetrievedChunk[];
  /** Null when only the chunks were asked for. */
  response: GeneratedResponse | null;
}

/** The prompt and the inference parameters of one model call; no prompt means Bedrock's own. */
export interface ModelStep {
  promptTemplate?: string;
  maxTokens: number;
  stopSequences: string[];
  temperature: number;
  topP: number;
}

export interface GenerateResponseInput extends RetrieveInput {
  modelArn: string;
  sessionId?: string;
  /** How the model writes the response. */
  generation: ModelStep;
  /** How the model turns the question and the conversation into the query. */
  orchestration: ModelStep;
}
