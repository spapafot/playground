import {
  serviceRoleError,
  type ServiceRoleChoice,
  suggestRoleName,
} from '../../../../components/service-role';
import { type TagDraft, toTagMap } from '../../../../utils/tags';
import { validateBedrockTags } from '../../components/bedrock-tags';
import type { FoundationModel } from '../../bedrock-types';
import { hasErrors } from '../../components/form-errors';
import type { ModelSelection } from '../../components/model-selection';
import {
  defaultDataSourceName,
  defaultKnowledgeBaseName,
  ROLE_NAME_PREFIX,
  validateDescription,
  validateResourceName,
} from '../knowledge-bases-format';
import type { CreateKnowledgeBaseInput, VectorStoreInput } from '../knowledge-bases-types';
import {
  type DataSourceDraft,
  type DataSourceErrors,
  initialDataSource,
  keyArnError,
  validateDataSource,
} from './data-source-form';
import {
  EMPTY_OPEN_SEARCH_STORE,
  type OpenSearchStoreDraft,
  type OpenSearchStoreErrors,
  trimOpenSearchStore,
  validateOpenSearchStore,
} from './open-search-store';

/**
 * The embeddings models that Bedrock documents for a Knowledge Base, with the dimensions of their
 * vectors. The largest comes last and is the default.
 */
const DIMENSIONS_OF_MODEL: Readonly<Record<string, readonly number[]>> = {
  'amazon.titan-embed-text-v1': [1536],
  'amazon.titan-embed-text-v2:0': [256, 512, 1024],
  'cohere.embed-english-v3': [1024],
  'cohere.embed-multilingual-v3': [1024],
};

export const VECTOR_KB_STEP = { details: 0, dataSource: 1, storage: 2, review: 3 } as const;

export type VectorStoreMethod = 'QUICK_CREATE' | 'EXISTING';
export type VectorStoreType = 'S3_VECTORS' | 'OPENSEARCH_SERVERLESS';

export interface VectorKnowledgeBaseValues {
  name: string;
  description: string;
  role: ServiceRoleChoice;
  /** Kept so that the field offers it again after another choice. */
  suggestedRoleName: string;
  tags: TagDraft[];
  dataSource: DataSourceDraft;
  embeddingModel: ModelSelection | null;
  dimension: number | null;
  storeMethod: VectorStoreMethod;
  /** Of the existing store. Read it with storeTypeOf: a new store is always S3 Vectors. */
  existingStoreType: VectorStoreType;
  usesStoreKey: boolean;
  storeKeyArn: string;
  vectorBucketName: string | null;
  indexArn: string | null;
  openSearchStore: OpenSearchStoreDraft;
}

export interface DetailsErrors {
  name?: string;
  description?: string;
  role?: string;
  tags: Array<string | null>;
}

export interface StorageErrors {
  embeddingModel?: string;
  storeKeyArn?: string;
  vectorBucketName?: string;
  indexArn?: string;
  openSearchStore?: OpenSearchStoreErrors;
}

export function initialVectorKnowledgeBase(): VectorKnowledgeBaseValues {
  const name = defaultKnowledgeBaseName();
  const suggestedRoleName = suggestRoleName(ROLE_NAME_PREFIX);
  return {
    name,
    description: '',
    role: { mode: 'new', roleName: suggestedRoleName },
    suggestedRoleName,
    tags: [],
    dataSource: initialDataSource(defaultDataSourceName(name)),
    embeddingModel: null,
    dimension: null,
    storeMethod: 'QUICK_CREATE',
    existingStoreType: 'S3_VECTORS',
    usesStoreKey: false,
    storeKeyArn: '',
    vectorBucketName: null,
    indexArn: null,
    openSearchStore: EMPTY_OPEN_SEARCH_STORE,
  };
}

/** The name of the data source follows the name of the Knowledge Base until it is edited. */
export function withName(
  values: VectorKnowledgeBaseValues,
  name: string,
): VectorKnowledgeBaseValues {
  const { dataSource } = values;
  const isSuggested = dataSource.name === defaultDataSourceName(values.name);
  return {
    ...values,
    name,
    dataSource: isSuggested ? { ...dataSource, name: defaultDataSourceName(name) } : dataSource,
  };
}

export function isEmbeddingModel({ modelId }: FoundationModel): boolean {
  return modelId in DIMENSIONS_OF_MODEL;
}

export function dimensionsOf(model: ModelSelection | null): readonly number[] {
  return (model && DIMENSIONS_OF_MODEL[model.model.modelId]) ?? [];
}

export function storeTypeOf(values: VectorKnowledgeBaseValues): VectorStoreType {
  return values.storeMethod === 'EXISTING' ? values.existingStoreType : 'S3_VECTORS';
}

/** The collection that a new service role has to reach, or null for another store. */
export function collectionArnOf(values: VectorKnowledgeBaseValues): string | null {
  if (storeTypeOf(values) !== 'OPENSEARCH_SERVERLESS') return null;
  return values.openSearchStore.collectionArn.trim();
}

export function validateDetails(values: VectorKnowledgeBaseValues): DetailsErrors {
  return {
    name: validateResourceName(values.name) ?? undefined,
    description: validateDescription(values.description) ?? undefined,
    role: serviceRoleError(values.role) ?? undefined,
    tags: validateBedrockTags(values.tags),
  };
}

function vectorIndexError(
  { vectorBucketName, indexArn, dimension }: VectorKnowledgeBaseValues,
  indexDimension: number | null,
): string | undefined {
  if (!vectorBucketName) return undefined;
  if (!indexArn) return 'Choose a vector index.';
  if (!dimension || !indexDimension || dimension === indexDimension) return undefined;
  return `The index has ${indexDimension} dimensions, but the embeddings model writes vectors with ${dimension}. Choose another index or change the vector dimensions.`;
}

/** `indexDimension` is that of the chosen index, or null while it is not known. */
export function validateStorage(
  values: VectorKnowledgeBaseValues,
  indexDimension: number | null,
): StorageErrors {
  const embeddingModel = values.embeddingModel ? undefined : 'Select an embeddings model.';
  if (values.storeMethod === 'QUICK_CREATE') {
    return {
      embeddingModel,
      storeKeyArn: values.usesStoreKey ? keyArnError(values.storeKeyArn) : undefined,
    };
  }
  if (storeTypeOf(values) === 'OPENSEARCH_SERVERLESS') {
    return { embeddingModel, openSearchStore: validateOpenSearchStore(values.openSearchStore) };
  }
  return {
    embeddingModel,
    vectorBucketName: values.vectorBucketName ? undefined : 'Choose a vector bucket.',
    indexArn: vectorIndexError(values, indexDimension),
  };
}

export interface VectorKnowledgeBaseErrors {
  details: DetailsErrors;
  dataSource: DataSourceErrors;
  storage: StorageErrors;
}

export function validateVectorKnowledgeBase(
  values: VectorKnowledgeBaseValues,
  indexDimension: number | null,
): VectorKnowledgeBaseErrors {
  return {
    details: validateDetails(values),
    dataSource: validateDataSource(values.dataSource),
    storage: validateStorage(values, indexDimension),
  };
}

/** The first step before `end` with an error, or null. */
export function firstInvalidStep(errors: VectorKnowledgeBaseErrors, end: number): number | null {
  const step = [errors.details, errors.dataSource, errors.storage]
    .slice(0, end)
    .findIndex(hasErrors);
  return step === -1 ? null : step;
}

function toVectorStoreInput(values: VectorKnowledgeBaseValues): VectorStoreInput {
  if (values.storeMethod === 'QUICK_CREATE') {
    return {
      method: 'QUICK_CREATE',
      dimension: values.dimension ?? 0,
      kmsKeyArn: values.usesStoreKey ? values.storeKeyArn.trim() : undefined,
    };
  }
  if (storeTypeOf(values) === 'OPENSEARCH_SERVERLESS') {
    return { method: 'OPENSEARCH_SERVERLESS', ...trimOpenSearchStore(values.openSearchStore) };
  }
  return { method: 'EXISTING', indexArn: values.indexArn ?? '' };
}

/** Call it with values that passed the validation. */
export function toVectorKnowledgeBaseInput(
  values: VectorKnowledgeBaseValues,
  roleArn: string,
): CreateKnowledgeBaseInput {
  const hasDimensionChoice = dimensionsOf(values.embeddingModel).length > 1;
  return {
    type: 'VECTOR',
    name: values.name,
    description: values.description || undefined,
    roleArn,
    tags: values.tags.length > 0 ? toTagMap(values.tags) : undefined,
    embeddingModelArn: values.embeddingModel?.model.modelArn ?? '',
    embeddingDimensions: hasDimensionChoice ? (values.dimension ?? undefined) : undefined,
    vectorStore: toVectorStoreInput(values),
  };
}
