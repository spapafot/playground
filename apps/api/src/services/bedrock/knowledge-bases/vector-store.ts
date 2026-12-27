import { randomBytes } from 'node:crypto';
import {
  CreateKnowledgeBaseCommand,
  type KnowledgeBase,
  type OpenSearchServerlessConfiguration,
  type StorageConfiguration,
} from '@aws-sdk/client-bedrock-agent';
import {
  CreateIndexCommand,
  CreateVectorBucketCommand,
  DeleteIndexCommand,
  DeleteVectorBucketCommand,
  GetIndexCommand,
} from '@aws-sdk/client-s3vectors';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import type { BedrockContext } from '../bedrock-context.js';

const VECTOR_BUCKET_PREFIX = 'bedrock-knowledge-base-';
const VECTOR_BUCKET_SUFFIX_BYTES = 4;
const VECTOR_INDEX_NAME = 'bedrock-knowledge-base-default-index';
/** Bedrock keeps the text of a chunk under these keys, which are too long to filter by. */
const NON_FILTERABLE_METADATA_KEYS = ['AMAZON_BEDROCK_TEXT', 'AMAZON_BEDROCK_METADATA'];
const VECTOR_INDEX_ARN_PATTERN = /:bucket\/([^/]+)\/index\/([^/]+)$/;
const VECTOR_BUCKET_ARN_PATTERN = /:bucket\/([^/]+)$/;

export interface VectorStoreDto {
  /** S3_VECTORS, OPENSEARCH_SERVERLESS, or a store that Playground can't connect to. */
  type: string;
  vectorBucketName: string | null;
  indexName: string | null;
  /** The collection of OpenSearch Serverless, and the fields of its index. */
  collectionArn: string | null;
  fieldMapping: { vectorField: string; textField: string; metadataField: string } | null;
}

interface OpenSearchStoreInput {
  method: 'OPENSEARCH_SERVERLESS';
  collectionArn: string;
  indexName: string;
  vectorField: string;
  textField: string;
  metadataField: string;
}

/** A new or an existing index of S3 Vectors, or an existing one of OpenSearch Serverless. */
export type VectorStoreInput =
  | { method: 'QUICK_CREATE'; dimension: number; kmsKeyArn?: string }
  | { method: 'EXISTING'; indexArn: string }
  | OpenSearchStoreInput;

export interface CreateVectorKnowledgeBaseInput {
  name: string;
  description?: string;
  roleArn: string;
  tags?: Record<string, string>;
  embeddingModelArn: string;
  /** Only for a model with a choice of dimensions; the others refuse the setting. */
  embeddingDimensions?: number;
  vectorStore: VectorStoreInput;
}

function toFieldMapping(
  configuration: OpenSearchServerlessConfiguration | undefined,
): VectorStoreDto['fieldMapping'] {
  const fields = configuration?.fieldMapping;
  if (!fields) return null;
  return {
    vectorField: fields.vectorField ?? '',
    textField: fields.textField ?? '',
    metadataField: fields.metadataField ?? '',
  };
}

/**
 * A knowledge base names its index of S3 Vectors by ARN, or by the ARN of the bucket and the
 * index name.
 */
export function toVectorStoreDto(storage: StorageConfiguration | undefined): VectorStoreDto | null {
  if (!storage?.type) return null;
  const { indexArn, vectorBucketArn, indexName } = storage.s3VectorsConfiguration ?? {};
  const openSearch = storage.opensearchServerlessConfiguration;
  const [, bucketOfIndex, nameOfIndex] = VECTOR_INDEX_ARN_PATTERN.exec(indexArn ?? '') ?? [];
  const [, bucketName] = VECTOR_BUCKET_ARN_PATTERN.exec(vectorBucketArn ?? '') ?? [];
  return {
    type: storage.type,
    vectorBucketName: bucketOfIndex ?? bucketName ?? null,
    indexName: nameOfIndex ?? indexName ?? openSearch?.vectorIndexName ?? null,
    collectionArn: openSearch?.collectionArn ?? null,
    fieldMapping: toFieldMapping(openSearch),
  };
}

type OnFailure = (undo: () => Promise<unknown>, leftover: string) => void;

/** A vector bucket with one index, as the console's "Quick create a new vector store". */
async function quickCreateIndex(
  context: BedrockContext,
  { dimension, kmsKeyArn }: { dimension: number; kmsKeyArn?: string },
  onFailure: OnFailure,
): Promise<string> {
  const suffix = randomBytes(VECTOR_BUCKET_SUFFIX_BYTES).toString('hex');
  const vectorBucketName = `${VECTOR_BUCKET_PREFIX}${suffix}`;
  const index = { vectorBucketName, indexName: VECTOR_INDEX_NAME };
  await context.s3Vectors().send(
    new CreateVectorBucketCommand({
      vectorBucketName,
      encryptionConfiguration: kmsKeyArn ? { sseType: 'aws:kms', kmsKeyArn } : undefined,
    }),
  );
  onFailure(
    () => context.s3Vectors().send(new DeleteVectorBucketCommand({ vectorBucketName })),
    `The new vector bucket ${vectorBucketName} is still there.`,
  );
  await context.s3Vectors().send(
    new CreateIndexCommand({
      ...index,
      dataType: 'float32',
      dimension,
      distanceMetric: 'cosine',
      metadataConfiguration: { nonFilterableMetadataKeys: NON_FILTERABLE_METADATA_KEYS },
    }),
  );
  onFailure(
    () => context.s3Vectors().send(new DeleteIndexCommand(index)),
    `Its vector index ${VECTOR_INDEX_NAME} is still there.`,
  );
  const created = await context.s3Vectors().send(new GetIndexCommand(index));
  if (!created.index?.indexArn) throw new Error('GetIndex returned no vector index.');
  return created.index.indexArn;
}

async function toStorageConfiguration(
  context: BedrockContext,
  vectorStore: VectorStoreInput,
  onFailure: OnFailure,
): Promise<StorageConfiguration> {
  switch (vectorStore.method) {
    case 'QUICK_CREATE': {
      const indexArn = await quickCreateIndex(context, vectorStore, onFailure);
      return { type: 'S3_VECTORS', s3VectorsConfiguration: { indexArn } };
    }
    case 'EXISTING':
      return {
        type: 'S3_VECTORS',
        s3VectorsConfiguration: { indexArn: vectorStore.indexArn },
      };
    case 'OPENSEARCH_SERVERLESS': {
      const { collectionArn, indexName, vectorField, textField, metadataField } = vectorStore;
      return {
        type: 'OPENSEARCH_SERVERLESS',
        opensearchServerlessConfiguration: {
          collectionArn,
          vectorIndexName: indexName,
          fieldMapping: { vectorField, textField, metadataField },
        },
      };
    }
  }
}

/** A knowledge base with its own embeddings model and vector store. */
export async function createVectorKnowledgeBase(
  context: BedrockContext,
  input: CreateVectorKnowledgeBaseInput,
): Promise<KnowledgeBase> {
  const { embeddingDimensions } = input;
  const hasTags = input.tags !== undefined && Object.keys(input.tags).length > 0;
  return withReportedRollback('Delete what is left in the S3 console.', async (onFailure) => {
    const storageConfiguration = await toStorageConfiguration(
      context,
      input.vectorStore,
      onFailure,
    );
    const response = await context.agent().send(
      new CreateKnowledgeBaseCommand({
        name: input.name,
        description: input.description || undefined,
        roleArn: input.roleArn,
        knowledgeBaseConfiguration: {
          type: 'VECTOR',
          vectorKnowledgeBaseConfiguration: {
            embeddingModelArn: input.embeddingModelArn,
            embeddingModelConfiguration:
              embeddingDimensions === undefined
                ? undefined
                : {
                    bedrockEmbeddingModelConfiguration: {
                      dimensions: embeddingDimensions,
                      embeddingDataType: 'FLOAT32',
                    },
                  },
          },
        },
        storageConfiguration,
        tags: hasTags ? input.tags : undefined,
      }),
    );
    if (!response.knowledgeBase) throw new Error('CreateKnowledgeBase returned no knowledge base.');
    return response.knowledgeBase;
  });
}
