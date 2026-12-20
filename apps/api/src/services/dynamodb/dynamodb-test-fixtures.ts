import { DynamoDBClient, type TableDescription } from '@aws-sdk/client-dynamodb';
import { KMSClient } from '@aws-sdk/client-kms';
import { S3Client } from '@aws-sdk/client-s3';
import type { DynamodbContext } from './dynamodb-context.js';

const REGION = 'us-east-1';

/** Real clients, so aws-sdk-client-mock's mockClient(DynamoDBClient) and (KMSClient) catch them. */
export function createTestContext(): DynamodbContext {
  return {
    dynamodb: () => new DynamoDBClient({ region: REGION }),
    kms: () => new KMSClient({ region: REGION }),
    s3: () => new S3Client({ region: REGION }),
  };
}

export const TABLE_ARN = 'arn:aws:dynamodb:us-east-1:000000000000:table/orders';
const CREATED_AT = new Date('2026-11-14T08:00:00.000Z');

export function onDemandTable(changes: Partial<TableDescription> = {}): TableDescription {
  return {
    TableName: 'orders',
    TableArn: TABLE_ARN,
    TableStatus: 'ACTIVE',
    CreationDateTime: CREATED_AT,
    AttributeDefinitions: [
      { AttributeName: 'pk', AttributeType: 'S' },
      { AttributeName: 'sk', AttributeType: 'N' },
      { AttributeName: 'gpk', AttributeType: 'B' },
    ],
    KeySchema: [
      { AttributeName: 'pk', KeyType: 'HASH' },
      { AttributeName: 'sk', KeyType: 'RANGE' },
    ],
    BillingModeSummary: { BillingMode: 'PAY_PER_REQUEST' },
    ProvisionedThroughput: { ReadCapacityUnits: 0, WriteCapacityUnits: 0 },
    TableSizeBytes: 403,
    ItemCount: 1,
    DeletionProtectionEnabled: false,
    ...changes,
  };
}

export const GLOBAL_INDEX = {
  IndexName: 'by-gpk',
  IndexStatus: 'ACTIVE' as const,
  KeySchema: [{ AttributeName: 'gpk', KeyType: 'HASH' as const }],
  Projection: { ProjectionType: 'INCLUDE' as const, NonKeyAttributes: ['a', 'b'] },
  ProvisionedThroughput: { ReadCapacityUnits: 3, WriteCapacityUnits: 4 },
  IndexSizeBytes: 10,
  ItemCount: 2,
};
