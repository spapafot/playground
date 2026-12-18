import {
  type BulkOperationDescription,
  CancelBulkOperationCommand,
  DescribeBulkOperationCommand,
  type InputCompressionType,
  ListBulkOperationsCommand,
  type OutputTypeEnum,
  StartBulkPutItemsCommand,
} from '@aws-sdk/client-dynamodb';
import type { DynamodbContext } from '../dynamodb-context.js';

export interface BulkOperation {
  arn: string;
  /** IN_PROGRESS, COMPLETED, COMPLETED_WITH_ERRORS, CANCELLING, CANCELLED or FAILED. */
  status: string;
  tableName: string;
  inputBucket: string | null;
  inputPrefix: string | null;
  inputFormat: string | null;
  outputBucket: string | null;
  outputPrefix: string | null;
  outputTypes: string[];
  startTime: string | null;
  endTime: string | null;
  processedItemCount: number | null;
  failedItemCount: number | null;
  processedInputBytes: number | null;
  totalInputBytes: number | null;
  performanceTier: string | null;
  maxWriteRequestUnits: number | null;
  failureMessage: string | null;
}

export interface BulkPutInput {
  tableName: string;
  inputBucket: string;
  inputPrefix?: string;
  inputFormat: 'DYNAMODB_JSON' | 'ION';
  compression: InputCompressionType;
  outputBucket: string;
  outputPrefix?: string;
  outputTypes: OutputTypeEnum[];
  maxWriteRequestUnits?: number;
  performanceTier: 'STANDARD' | 'ACCELERATED';
}

function iso(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

export function toBulkOperation(description: BulkOperationDescription): BulkOperation {
  const input = description.InputS3Configuration;
  const output = description.OutputS3Configuration;
  return {
    arn: description.BulkOperationArn ?? '',
    status: description.BulkOperationStatus ?? 'IN_PROGRESS',
    tableName: description.TableDetails?.[0]?.TableName ?? '',
    inputBucket: input?.S3Bucket ?? null,
    inputPrefix: input?.S3KeyPrefix ?? null,
    inputFormat: input?.InputFormat ?? null,
    outputBucket: output?.S3Bucket ?? null,
    outputPrefix: output?.S3KeyPrefix ?? null,
    outputTypes: output?.OutputType ?? [],
    startTime: iso(description.StartTime),
    endTime: iso(description.EndTime),
    processedItemCount: description.ProcessedItemCount ?? null,
    failedItemCount: description.FailedItemCount ?? null,
    processedInputBytes: description.ProcessedInputBytes ?? null,
    totalInputBytes: description.TotalInputBytes ?? null,
    performanceTier: description.PerformanceTier ?? null,
    maxWriteRequestUnits: description.MaxWriteRequestUnits ?? null,
    failureMessage: description.FailureMessage ?? null,
  };
}

/** Bulk put items: writes the items of S3 objects into an existing table. */
export function createBulkOperationsService(context: DynamodbContext) {
  const client = () => context.dynamodb();

  async function getBulkOperation(arn: string): Promise<BulkOperation> {
    const response = await client().send(
      new DescribeBulkOperationCommand({ BulkOperationArn: arn }),
    );
    if (!response.BulkOperationDescription) throw new Error(`No description for ${arn}.`);
    return toBulkOperation(response.BulkOperationDescription);
  }

  async function listBulkOperations(): Promise<BulkOperation[]> {
    const arns: string[] = [];
    let nextToken: string | undefined;
    do {
      const page = await client().send(new ListBulkOperationsCommand({ NextToken: nextToken }));
      arns.push(
        ...(page.BulkOperationsSummaryList ?? []).map((summary) => summary.BulkOperationArn ?? ''),
      );
      nextToken = page.NextToken;
    } while (nextToken);
    const operations = await Promise.all(arns.filter(Boolean).map(getBulkOperation));
    return operations.sort((first, second) =>
      (second.startTime ?? '').localeCompare(first.startTime ?? ''),
    );
  }

  async function startBulkPut(input: BulkPutInput): Promise<BulkOperation> {
    const response = await client().send(
      new StartBulkPutItemsCommand({
        TableName: input.tableName,
        InputS3Configuration: {
          S3Bucket: input.inputBucket,
          S3KeyPrefix: input.inputPrefix,
          InputFormat: input.inputFormat,
          InputCompressionType: input.compression,
        },
        OutputS3Configuration: {
          S3Bucket: input.outputBucket,
          S3KeyPrefix: input.outputPrefix,
          OutputType: input.outputTypes,
        },
        MaxWriteRequestUnits: input.maxWriteRequestUnits,
        PerformanceTier: input.performanceTier,
      }),
    );
    if (!response.BulkOperationDescription) throw new Error('DynamoDB returned no operation.');
    return toBulkOperation(response.BulkOperationDescription);
  }

  async function cancelBulkOperation(arn: string): Promise<void> {
    await client().send(new CancelBulkOperationCommand({ BulkOperationArn: arn }));
  }

  return { listBulkOperations, getBulkOperation, startBulkPut, cancelBulkOperation };
}

export type BulkOperationsService = ReturnType<typeof createBulkOperationsService>;
