import { PutRecordBatchCommand } from '@aws-sdk/client-firehose';
import type { FirehoseContext } from './firehose-common.js';

export interface PutRecordsResultDto {
  failedCount: number;
  /** Why the first of them failed. */
  failure: string | null;
}

/** For the demo data of a stream. Each text is one record. */
export async function putRecords(
  context: FirehoseContext,
  streamName: string,
  records: string[],
): Promise<PutRecordsResultDto> {
  const encoder = new TextEncoder();
  const { FailedPutCount: failedCount = 0, RequestResponses: answers = [] } = await context
    .firehose()
    .send(
      new PutRecordBatchCommand({
        DeliveryStreamName: streamName,
        Records: records.map((record) => ({ Data: encoder.encode(record) })),
      }),
    );
  const failure = answers.find(({ ErrorCode: code }) => code !== undefined)?.ErrorMessage ?? null;
  return { failedCount, failure };
}
