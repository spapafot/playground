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
  createdAt: string | null;
  updatedAt: string | null;
  failureReasons: string[];
}

export interface DataSourceWithSync extends DataSource {
  latestIngestionJob: IngestionJob | null;
}

export interface CreateKnowledgeBaseInput {
  name: string;
  description?: string;
  roleArn: string;
  tags?: Record<string, string>;
}

/** Only what the user changed. An empty description removes it. */
export type UpdateKnowledgeBaseInput = Partial<Record<'name' | 'description' | 'roleArn', string>>;

export interface CreateDataSourceInput {
  name: string;
  description?: string;
  s3Uri: string;
}
