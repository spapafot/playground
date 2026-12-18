import { UpdateTableCommand } from '@aws-sdk/client-dynamodb';
import { billingModeOf, describeTable } from '../dynamodb-common.js';
import type { DynamodbContext } from '../dynamodb-context.js';
import type { KeyAttribute } from '../dynamodb-expressions.js';
import {
  type GlobalIndexInput,
  type IndexProjectionInput,
  toAttributeDefinitions,
  toKeySchema,
  toProjection,
} from '../tables/create-table-input.js';

export type DistanceFunction = 'COSINE' | 'EUCLIDEAN' | 'DOT_PRODUCT';

export interface VectorIndexInput extends IndexProjectionInput {
  name: string;
  vectorAttribute: string;
  dimensions: number;
  distanceFunction: DistanceFunction;
}

/** Global and vector indexes added to or removed from an existing table with UpdateTable. */
export function createIndexesService(context: DynamodbContext) {
  const client = () => context.dynamodb();

  async function createGlobalIndex(tableName: string, index: GlobalIndexInput): Promise<void> {
    const description = await describeTable(context, tableName);
    const tableKeys: KeyAttribute[] = (description.AttributeDefinitions ?? []).map(
      (definition) => ({
        name: definition.AttributeName ?? '',
        type: (definition.AttributeType as KeyAttribute['type'] | undefined) ?? 'S',
      }),
    );
    const isProvisioned = billingModeOf(description) === 'PROVISIONED';
    const tableThroughput = description.ProvisionedThroughput;
    await client().send(
      new UpdateTableCommand({
        TableName: tableName,
        // Existing definitions first, so a key reused with another type is refused by name
        AttributeDefinitions: toAttributeDefinitions([
          ...tableKeys,
          index.partitionKey,
          ...(index.sortKey ? [index.sortKey] : []),
        ]),
        GlobalSecondaryIndexUpdates: [
          {
            Create: {
              IndexName: index.name,
              KeySchema: toKeySchema(index.partitionKey, index.sortKey),
              Projection: toProjection(index),
              // Provisioned tables need capacity for every new index
              ProvisionedThroughput: isProvisioned
                ? {
                    ReadCapacityUnits: index.readCapacity ?? tableThroughput?.ReadCapacityUnits,
                    WriteCapacityUnits: index.writeCapacity ?? tableThroughput?.WriteCapacityUnits,
                  }
                : undefined,
            },
          },
        ],
      }),
    );
  }

  async function deleteGlobalIndex(tableName: string, indexName: string): Promise<void> {
    await client().send(
      new UpdateTableCommand({
        TableName: tableName,
        GlobalSecondaryIndexUpdates: [{ Delete: { IndexName: indexName } }],
      }),
    );
  }

  async function createVectorIndex(tableName: string, index: VectorIndexInput): Promise<void> {
    await client().send(
      new UpdateTableCommand({
        TableName: tableName,
        VectorIndexUpdates: [
          {
            Create: {
              IndexName: index.name,
              VectorAttribute: { AttributeName: index.vectorAttribute },
              Dimensions: index.dimensions,
              DistanceFunction: index.distanceFunction,
              Projection: toProjection(index),
            },
          },
        ],
      }),
    );
  }

  async function deleteVectorIndex(tableName: string, indexName: string): Promise<void> {
    await client().send(
      new UpdateTableCommand({
        TableName: tableName,
        VectorIndexUpdates: [{ Delete: { IndexName: indexName } }],
      }),
    );
  }

  return { createGlobalIndex, deleteGlobalIndex, createVectorIndex, deleteVectorIndex };
}

export type IndexesService = ReturnType<typeof createIndexesService>;
