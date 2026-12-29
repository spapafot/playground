import {
  type KinesisClient,
  paginateListStreams,
  type StreamSummary,
} from '@aws-sdk/client-kinesis';

export interface DataStreamDto {
  name: string;
  arn: string;
  /** "CREATING", "DELETING", "ACTIVE" or "UPDATING". */
  status: string;
  /** "PROVISIONED" or "ON_DEMAND". */
  capacityMode: string | null;
}

export function toDataStream(stream: StreamSummary): DataStreamDto {
  return {
    name: stream.StreamName ?? '',
    arn: stream.StreamARN ?? '',
    status: stream.StreamStatus ?? '',
    capacityMode: stream.StreamModeDetails?.StreamMode ?? null,
  };
}

export function createKinesisService(getClient: () => KinesisClient) {
  async function listDataStreams(): Promise<DataStreamDto[]> {
    const streams: DataStreamDto[] = [];
    for await (const page of paginateListStreams({ client: getClient() }, {})) {
      streams.push(...(page.StreamSummaries ?? []).map(toDataStream));
    }
    return streams;
  }

  async function countDataStreams(): Promise<number> {
    return (await listDataStreams()).length;
  }

  return { listDataStreams, countDataStreams };
}

export type KinesisService = ReturnType<typeof createKinesisService>;
