import { EMPTY_VALUE } from '../../../config';
import { isS3Uri } from '../components/s3-location';
import type {
  CreateDataSourceInput,
  DataSource,
  IngestionJob,
  KnowledgeBase,
  KnowledgeBaseDocument,
} from './knowledge-bases-types';
import type { StatusDisplay } from '../bedrock-format';

export type { StatusDisplay };

export const MAX_RESOURCE_NAME_LENGTH = 100;
export const MAX_DESCRIPTION_LENGTH = 200;
// Bedrock's pattern: letters and digits, each optionally followed by one _ or -
const RESOURCE_NAME_PATTERN = /^([0-9a-zA-Z][_-]?){1,100}$/;
const DEFAULT_NAME_SUFFIX_LENGTH = 5;
const DEFAULT_NAME_PREFIX = 'knowledge-base-quick-start';
const VALID_CHARACTERS_TEXT = 'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen).';

export const DATA_SOURCE_NAME_CONSTRAINT = `${VALID_CHARACTERS_TEXT} The name can have up to 100 characters.`;

/** The console's suggested service role name starts with this. */
export const ROLE_NAME_PREFIX = 'AmazonBedrockExecutionRoleForKnowledgeBase';

/** How often a page re-reads a resource while its status is changing. */
export const TRANSITIONAL_REFRESH_MS = 2000;

const TRANSITIONAL_KNOWLEDGE_BASE_STATUSES = new Set(['CREATING', 'UPDATING', 'DELETING']);
const TRANSITIONAL_DATA_SOURCE_STATUSES = new Set(['CREATING', 'UPDATING', 'DELETING']);
const RUNNING_SYNC_STATUSES = new Set(['STARTING', 'IN_PROGRESS', 'STOPPING']);
const STOPPABLE_SYNC_STATUSES = new Set(['STARTING', 'IN_PROGRESS']);

const KNOWLEDGE_BASE_STATUSES: Record<string, StatusDisplay> = {
  ACTIVE: { label: 'Active', type: 'success' },
  CREATING: { label: 'Creating', type: 'in-progress' },
  UPDATING: { label: 'Updating', type: 'in-progress' },
  DELETING: { label: 'Deleting', type: 'in-progress' },
  FAILED: { label: 'Failed', type: 'error' },
  DELETE_UNSUCCESSFUL: { label: 'Delete unsuccessful', type: 'error' },
  UPDATE_UNSUCCESSFUL: { label: 'Update unsuccessful', type: 'error' },
};

const DATA_SOURCE_STATUSES: Record<string, StatusDisplay> = {
  AVAILABLE: { label: 'Available', type: 'success' },
  CREATING: { label: 'Creating', type: 'in-progress' },
  UPDATING: { label: 'Updating', type: 'in-progress' },
  DELETING: { label: 'Deleting', type: 'in-progress' },
  FAILED: { label: 'Failed', type: 'error' },
  DELETE_UNSUCCESSFUL: { label: 'Delete unsuccessful', type: 'error' },
};

const SYNC_STATUSES: Record<string, StatusDisplay> = {
  STARTING: { label: 'Starting', type: 'in-progress' },
  IN_PROGRESS: { label: 'In progress', type: 'in-progress' },
  COMPLETE: { label: 'Complete', type: 'success' },
  FAILED: { label: 'Failed', type: 'error' },
  STOPPING: { label: 'Stopping', type: 'in-progress' },
  STOPPED: { label: 'Stopped', type: 'stopped' },
};

const DOCUMENT_STATUSES: Record<string, StatusDisplay> = {
  INDEXED: { label: 'Indexed', type: 'success' },
  PARTIALLY_INDEXED: { label: 'Partially indexed', type: 'warning' },
  METADATA_PARTIALLY_INDEXED: { label: 'Metadata partially indexed', type: 'warning' },
  METADATA_UPDATE_FAILED: { label: 'Metadata update failed', type: 'error' },
  FAILED: { label: 'Failed', type: 'error' },
  IGNORED: { label: 'Ignored', type: 'stopped' },
  PENDING: { label: 'Pending', type: 'pending' },
  STARTING: { label: 'Starting', type: 'in-progress' },
  IN_PROGRESS: { label: 'In progress', type: 'in-progress' },
  DELETING: { label: 'Deleting', type: 'in-progress' },
  DELETE_IN_PROGRESS: { label: 'Deleting', type: 'in-progress' },
};
const DELETING_DOCUMENT_STATUSES = new Set(['DELETING', 'DELETE_IN_PROGRESS']);
const SEARCHABLE_DOCUMENT_STATUSES = new Set([
  'INDEXED',
  'PARTIALLY_INDEXED',
  'METADATA_PARTIALLY_INDEXED',
]);
const TRANSITIONAL_DOCUMENT_STATUSES = new Set([
  'PENDING',
  'STARTING',
  'IN_PROGRESS',
  ...DELETING_DOCUMENT_STATUSES,
]);

const KNOWLEDGE_BASE_TYPES: Record<string, string> = {
  MANAGED: 'Managed',
  VECTOR: 'Vector store',
  KENDRA: 'Kendra GenAI index',
  SQL: 'Structured data store',
};

const VECTOR_STORE_TYPES: Record<string, string> = {
  S3_VECTORS: 'Amazon S3 Vectors',
  OPENSEARCH_SERVERLESS: 'Amazon OpenSearch Serverless',
  RDS: 'Amazon Aurora PostgreSQL',
};

const DATA_SOURCE_TYPES: Record<string, string> = {
  S3: 'Amazon S3',
  WEB: 'Web Crawler',
  CONFLUENCE: 'Confluence',
  SALESFORCE: 'Salesforce',
  SHAREPOINT: 'SharePoint',
  CUSTOM: 'Custom',
  REDSHIFT_METADATA: 'Amazon Redshift',
};

/** The data source type of a managed Knowledge Base. */
export const MANAGED_CONNECTOR_TYPE = 'MANAGED_KNOWLEDGE_BASE_CONNECTOR';

const DATA_DELETION_POLICIES: Record<string, string> = { DELETE: 'Delete', RETAIN: 'Retain' };

/** "SOME_VALUE" as "Some value", for values the console's labels do not cover. */
export function sentenceCase(value: string): string {
  const words = value.toLowerCase().replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function lookUpStatus(statuses: Record<string, StatusDisplay>, status: string): StatusDisplay {
  return statuses[status] ?? { label: sentenceCase(status), type: 'info' };
}

export function knowledgeBaseStatus(status: string): StatusDisplay {
  return lookUpStatus(KNOWLEDGE_BASE_STATUSES, status);
}

export function dataSourceStatus(status: string): StatusDisplay {
  return lookUpStatus(DATA_SOURCE_STATUSES, status);
}

export function syncStatus(status: string): StatusDisplay {
  return lookUpStatus(SYNC_STATUSES, status);
}

export function documentStatus(status: string): StatusDisplay {
  return lookUpStatus(DOCUMENT_STATUSES, status);
}

export function formatKnowledgeBaseType(type: string | null): string {
  if (!type) return EMPTY_VALUE;
  return KNOWLEDGE_BASE_TYPES[type] ?? sentenceCase(type);
}

export function formatVectorStoreType(type: string): string {
  return VECTOR_STORE_TYPES[type] ?? sentenceCase(type);
}

/** A managed connector data source that reads a bucket is the console's "Amazon S3" type. */
export function formatDataSourceType(dataSource: Pick<DataSource, 'type' | 's3Uri'>): string {
  if (dataSource.s3Uri) return DATA_SOURCE_TYPES.S3 ?? EMPTY_VALUE;
  if (!dataSource.type) return EMPTY_VALUE;
  return DATA_SOURCE_TYPES[dataSource.type] ?? sentenceCase(dataSource.type);
}

export function formatDataDeletionPolicy(policy: string | null): string {
  if (!policy) return EMPTY_VALUE;
  return DATA_DELETION_POLICIES[policy] ?? sentenceCase(policy);
}

export function isKnowledgeBaseTransitional(status: string): boolean {
  return TRANSITIONAL_KNOWLEDGE_BASE_STATUSES.has(status);
}

export function isDataSourceTransitional(status: string): boolean {
  return TRANSITIONAL_DATA_SOURCE_STATUSES.has(status);
}

export function isSyncRunning(job: Pick<IngestionJob, 'status'> | null): boolean {
  return job !== null && RUNNING_SYNC_STATUSES.has(job.status);
}

/** The documents of a custom data source are added one by one, so it has nothing to sync. */
export function hasSyncs({ type }: Pick<DataSource, 'type'>): boolean {
  return type !== 'CUSTOM';
}

/** A sync needs an available data source with no sync running (the emulator answers 409). */
export function canSync(
  dataSource: Pick<DataSource, 'type' | 'status'>,
  latestJob: Pick<IngestionJob, 'status'> | null,
): boolean {
  return hasSyncs(dataSource) && dataSource.status === 'AVAILABLE' && !isSyncRunning(latestJob);
}

export function isDocumentDeleting({ status }: Pick<KnowledgeBaseDocument, 'status'>): boolean {
  return DELETING_DOCUMENT_STATUSES.has(status);
}

export function isDocumentTransitional({ status }: Pick<KnowledgeBaseDocument, 'status'>): boolean {
  return TRANSITIONAL_DOCUMENT_STATUSES.has(status);
}

export function canStopSync(job: Pick<IngestionJob, 'status'>): boolean {
  return STOPPABLE_SYNC_STATUSES.has(job.status);
}

/** The console's KB name hint, with the character count. */
export function knowledgeBaseNameConstraint(name: string): string {
  return `${VALID_CHARACTERS_TEXT} Character count: ${name.length}/${MAX_RESOURCE_NAME_LENGTH}.`;
}

/** The form error for a knowledge base or data source name, or null when it is valid. */
export function validateResourceName(name: string): string | null {
  if (!name) return 'Enter a name.';
  if (name.length > MAX_RESOURCE_NAME_LENGTH) return 'The name can have up to 100 characters.';
  if (!RESOURCE_NAME_PATTERN.test(name)) {
    return 'Use letters, numbers, _ and -. Start with a letter or number and do not put two of _ and - in a row.';
  }
  return null;
}

export function validateDescription(description: string): string | null {
  return description.length > MAX_DESCRIPTION_LENGTH
    ? 'The description can have up to 200 characters.'
    : null;
}

/** A custom data source has no location. */
export function locationOf(dataSource: CreateDataSourceInput): string | undefined {
  return dataSource.type === 'S3' ? dataSource.s3Uri : undefined;
}

export function validateS3Uri(s3Uri: string): string | null {
  if (!s3Uri) return 'Enter the S3 URI of your source files.';
  return isS3Uri(s3Uri) ? null : 'Enter an S3 URI such as s3://bucket/prefix/.';
}

/** The console's default, for example "knowledge-base-quick-start-8mkfj". */
export function defaultKnowledgeBaseName(): string {
  const suffix = Math.random()
    .toString(36)
    .slice(2, 2 + DEFAULT_NAME_SUFFIX_LENGTH)
    .padEnd(DEFAULT_NAME_SUFFIX_LENGTH, '0');
  return `${DEFAULT_NAME_PREFIX}-${suffix}`;
}

/** The console names a KB's first data source "<KB name>-data-source". */
export function defaultDataSourceName(
  knowledgeBaseName: string,
  takenNames: string[] = [],
): string {
  const baseName = `${knowledgeBaseName}-data-source`;
  if (!takenNames.includes(baseName)) return baseName;
  let index = 2;
  while (takenNames.includes(`${baseName}-${index}`)) index += 1;
  return `${baseName}-${index}`;
}

export function countOrEmpty(count: number | null | undefined): string {
  return count === null || count === undefined ? EMPTY_VALUE : String(count);
}

/** Whether a search can find the document. */
export function isDocumentIndexed({ status }: Pick<KnowledgeBaseDocument, 'status'>): boolean {
  return SEARCHABLE_DOCUMENT_STATUSES.has(status);
}

export function formatEmbeddingModel(knowledgeBase: KnowledgeBase): string {
  if (knowledgeBase.embeddingModelArn) return knowledgeBase.embeddingModelArn;
  return knowledgeBase.embeddingModelType === 'MANAGED' ? 'Managed' : EMPTY_VALUE;
}
