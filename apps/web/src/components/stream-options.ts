import { request } from '../api/client';

export type StreamService = 'kinesis' | 'firehose';

/** A Kinesis data stream or a Firehose stream, as the forms of other services offer it. */
export interface StreamOption {
  name: string;
  arn: string;
  status: string;
  /** Another service can't put records into a Firehose stream that reads a data stream. */
  readsDataStream: boolean;
  /** A Firehose stream that decompresses takes nothing but the records of CloudWatch Logs. */
  takesOnlyLogs: boolean;
}

const LIST_PATHS: Readonly<Record<StreamService, string>> = {
  kinesis: '/kinesis/streams',
  firehose: '/firehose/streams',
};

const USABLE_STATUSES = ['ACTIVE', 'UPDATING'];

const STATUS_REASONS = new Map([
  ['CREATING', 'Not active yet'],
  ['DELETING', 'Being deleted'],
]);

/** Under the prefix of the service, so that a change in its pages refreshes the choice too. */
export function streamOptionsQueryKey(service: StreamService): readonly string[] {
  return [service, 'stream-options'];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toStreamOption(stream: unknown): StreamOption {
  if (!isRecord(stream) || typeof stream.name !== 'string' || typeof stream.arn !== 'string') {
    throw new Error('The list of streams has an unexpected shape.');
  }
  const { transformation } = stream;
  return {
    name: stream.name,
    arn: stream.arn,
    status: typeof stream.status === 'string' ? stream.status : 'ACTIVE',
    readsDataStream: isRecord(stream.kinesisSource),
    takesOnlyLogs: isRecord(transformation) && transformation.decompressesLogs === true,
  };
}

export async function listStreamOptions(service: StreamService): Promise<StreamOption[]> {
  const body = await request<unknown>(LIST_PATHS[service]);
  const streams = isRecord(body) ? body.streams : undefined;
  if (!Array.isArray(streams)) throw new Error('The list of streams has an unexpected shape.');
  return streams.map(toStreamOption);
}

/** Why a service can't use the stream, or undefined when it can. */
export function unusableReason(
  stream: StreamOption,
  { sendsLogs }: { sendsLogs: boolean },
): string | undefined {
  if (!USABLE_STATUSES.includes(stream.status)) {
    return STATUS_REASONS.get(stream.status) ?? 'Not active';
  }
  if (stream.readsDataStream) return 'Takes records only from its data stream';
  if (stream.takesOnlyLogs && !sendsLogs) return 'Takes records only from CloudWatch Logs';
  return undefined;
}
