import {
  type ApproximateCreationDateTimePrecision,
  DescribeKinesisStreamingDestinationCommand,
  DisableKinesisStreamingDestinationCommand,
  EnableKinesisStreamingDestinationCommand,
  UpdateKinesisStreamingDestinationCommand,
} from '@aws-sdk/client-dynamodb';
import type { DynamodbContext } from '../dynamodb-context.js';

export type CreationTimePrecision = ApproximateCreationDateTimePrecision;

export interface KinesisDestination {
  streamArn: string;
  /** ENABLING, ACTIVE, DISABLING, DISABLED, ENABLE_FAILED or UPDATING. */
  status: string;
  statusDescription: string | null;
  precision: CreationTimePrecision | null;
}

/** Kinesis Data Streams that receive a table's item changes (/tables/:name/kinesis-destinations). */
export function createStreamsService(context: DynamodbContext) {
  const client = () => context.dynamodb();

  async function listKinesisDestinations(tableName: string): Promise<KinesisDestination[]> {
    const response = await client().send(
      new DescribeKinesisStreamingDestinationCommand({ TableName: tableName }),
    );
    return (response.KinesisDataStreamDestinations ?? []).map((destination) => ({
      streamArn: destination.StreamArn ?? '',
      status: destination.DestinationStatus ?? 'ACTIVE',
      statusDescription: destination.DestinationStatusDescription ?? null,
      precision: destination.ApproximateCreationDateTimePrecision ?? null,
    }));
  }

  async function enableKinesisDestination(
    tableName: string,
    streamArn: string,
    precision: CreationTimePrecision,
  ): Promise<void> {
    await client().send(
      new EnableKinesisStreamingDestinationCommand({
        TableName: tableName,
        StreamArn: streamArn,
        EnableKinesisStreamingConfiguration: { ApproximateCreationDateTimePrecision: precision },
      }),
    );
  }

  async function updateKinesisDestination(
    tableName: string,
    streamArn: string,
    precision: CreationTimePrecision,
  ): Promise<void> {
    await client().send(
      new UpdateKinesisStreamingDestinationCommand({
        TableName: tableName,
        StreamArn: streamArn,
        UpdateKinesisStreamingConfiguration: { ApproximateCreationDateTimePrecision: precision },
      }),
    );
  }

  async function disableKinesisDestination(tableName: string, streamArn: string): Promise<void> {
    await client().send(
      new DisableKinesisStreamingDestinationCommand({ TableName: tableName, StreamArn: streamArn }),
    );
  }

  return {
    listKinesisDestinations,
    enableKinesisDestination,
    updateKinesisDestination,
    disableKinesisDestination,
  };
}

export type StreamsService = ReturnType<typeof createStreamsService>;
