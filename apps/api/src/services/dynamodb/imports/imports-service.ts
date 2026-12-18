import {
  DescribeImportCommand,
  type ImportTableDescription,
  ImportTableCommand,
  type InputCompressionType,
  type InputFormat,
  ListImportsCommand,
} from '@aws-sdk/client-dynamodb';
import type { DynamodbContext } from '../dynamodb-context.js';
import { DynamodbRequestError } from '../dynamodb-errors.js';
import {
  type GlobalIndexInput,
  toAttributeDefinitions,
  toKeySchema,
  toProjection,
  toSseSpecification,
} from '../tables/create-table-input.js';
import { assertUsableKey } from '../tables/table-encryption.js';
import type { EncryptionInput } from '../tables/table-updates.js';
import type { KeyAttribute } from '../dynamodb-expressions.js';

const HTTP_CONFLICT = 409;

export interface TableImport {
  arn: string;
  /** IN_PROGRESS, COMPLETED, CANCELLING, CANCELLED or FAILED. */
  status: string;
  tableName: string;
  tableArn: string | null;
  s3Bucket: string | null;
  s3KeyPrefix: string | null;
  format: string | null;
  compression: string | null;
  startTime: string | null;
  endTime: string | null;
  processedItemCount: number | null;
  importedItemCount: number | null;
  processedSizeBytes: number | null;
  errorCount: number | null;
  failureMessage: string | null;
}

export interface ImportInput {
  s3Bucket: string;
  s3KeyPrefix?: string;
  s3BucketOwner?: string;
  format: InputFormat;
  compression: InputCompressionType;
  /** CSV only: the delimiter, and headers when the files have none. */
  csvDelimiter?: string;
  csvHeaders?: string[];
  table: {
    name: string;
    partitionKey: KeyAttribute;
    sortKey?: KeyAttribute;
    billingMode: 'PAY_PER_REQUEST' | 'PROVISIONED';
    readCapacity?: number;
    writeCapacity?: number;
    globalIndexes: GlobalIndexInput[];
    encryption: EncryptionInput;
  };
}

function iso(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

function tableNameOf(tableArn: string | undefined): string {
  return tableArn?.slice(tableArn.lastIndexOf('/') + 1) ?? '';
}

export function toTableImport(description: ImportTableDescription): TableImport {
  return {
    arn: description.ImportArn ?? '',
    status: description.ImportStatus ?? 'IN_PROGRESS',
    tableName: description.TableCreationParameters?.TableName ?? tableNameOf(description.TableArn),
    tableArn: description.TableArn ?? null,
    s3Bucket: description.S3BucketSource?.S3Bucket ?? null,
    s3KeyPrefix: description.S3BucketSource?.S3KeyPrefix ?? null,
    format: description.InputFormat ?? null,
    compression: description.InputCompressionType ?? null,
    startTime: iso(description.StartTime),
    endTime: iso(description.EndTime),
    processedItemCount: description.ProcessedItemCount ?? null,
    importedItemCount: description.ImportedItemCount ?? null,
    processedSizeBytes: description.ProcessedSizeBytes ?? null,
    errorCount: description.ErrorCount ?? null,
    failureMessage: description.FailureMessage ?? null,
  };
}

export function createImportsService(context: DynamodbContext) {
  const client = () => context.dynamodb();

  async function getImport(importArn: string): Promise<TableImport> {
    const response = await client().send(new DescribeImportCommand({ ImportArn: importArn }));
    if (!response.ImportTableDescription) throw new Error(`No description for ${importArn}.`);
    return toTableImport(response.ImportTableDescription);
  }

  /** ListImports leaves out the counts and the failure, so each import is described. */
  async function listImports(): Promise<TableImport[]> {
    const arns: string[] = [];
    let nextToken: string | undefined;
    do {
      const page = await client().send(new ListImportsCommand({ NextToken: nextToken }));
      arns.push(...(page.ImportSummaryList ?? []).map((summary) => summary.ImportArn ?? ''));
      nextToken = page.NextToken;
    } while (nextToken);
    const imports = await Promise.all(arns.filter(Boolean).map(getImport));
    return imports.sort((first, second) =>
      (second.startTime ?? '').localeCompare(first.startTime ?? ''),
    );
  }

  async function importTable(input: ImportInput): Promise<TableImport> {
    const { table } = input;
    const throughput =
      table.billingMode === 'PROVISIONED'
        ? { ReadCapacityUnits: table.readCapacity, WriteCapacityUnits: table.writeCapacity }
        : undefined;
    const keys = [
      table.partitionKey,
      ...(table.sortKey ? [table.sortKey] : []),
      ...table.globalIndexes.flatMap((index) => [
        index.partitionKey,
        ...(index.sortKey ? [index.sortKey] : []),
      ]),
    ];
    const attributeDefinitions = toAttributeDefinitions(keys);
    await assertUsableKey(context, table.encryption);
    try {
      const response = await client().send(
        new ImportTableCommand({
          S3BucketSource: {
            S3Bucket: input.s3Bucket,
            S3KeyPrefix: input.s3KeyPrefix,
            S3BucketOwner: input.s3BucketOwner,
          },
          InputFormat: input.format,
          InputCompressionType: input.compression,
          InputFormatOptions:
            input.format === 'CSV'
              ? { Csv: { Delimiter: input.csvDelimiter, HeaderList: input.csvHeaders } }
              : undefined,
          TableCreationParameters: {
            TableName: table.name,
            AttributeDefinitions: attributeDefinitions,
            KeySchema: toKeySchema(table.partitionKey, table.sortKey),
            BillingMode: table.billingMode,
            ProvisionedThroughput: throughput,
            SSESpecification: toSseSpecification(table.encryption),
            GlobalSecondaryIndexes:
              table.globalIndexes.length > 0
                ? table.globalIndexes.map((index) => ({
                    IndexName: index.name,
                    KeySchema: toKeySchema(index.partitionKey, index.sortKey),
                    Projection: toProjection(index),
                    ProvisionedThroughput: throughput,
                  }))
                : undefined,
          },
        }),
      );
      if (!response.ImportTableDescription) throw new Error('DynamoDB returned no import.');
      return toTableImport(response.ImportTableDescription);
    } catch (error) {
      // ImportTable answers a taken table name with ResourceInUseException
      const isTaken =
        typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        error.name === 'ResourceInUseException';
      if (!isTaken) throw error;
      throw new DynamodbRequestError(
        'TableAlreadyExistsException',
        `A table named ${table.name} already exists.`,
        HTTP_CONFLICT,
      );
    }
  }

  return { listImports, getImport, importTable };
}

export type ImportsService = ReturnType<typeof createImportsService>;
