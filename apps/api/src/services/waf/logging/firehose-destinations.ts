import {
  type DeliveryStreamStatus,
  DescribeDeliveryStreamCommand,
  type FirehoseClient,
  ListDeliveryStreamsCommand,
} from '@aws-sdk/client-firehose';
import { readEach } from '../../shared/read-each.js';

/** WAF sends its logs only to resources whose name begins with this. */
const LOG_NAME_PREFIX = 'aws-waf-logs-';
const LIST_LIMIT = 100;

export interface FirehoseDestinationDto {
  name: string;
  arn: string;
  /** WAF loses the logs that it sends to a stream that isn't ACTIVE. */
  status: DeliveryStreamStatus | null;
}

async function listStreamNames(client: FirehoseClient): Promise<string[]> {
  const names: string[] = [];
  let hasMore = true;
  while (hasMore) {
    const page = await client.send(
      new ListDeliveryStreamsCommand({
        Limit: LIST_LIMIT,
        ExclusiveStartDeliveryStreamName: names.at(-1),
      }),
    );
    const pageNames = page.DeliveryStreamNames ?? [];
    names.push(...pageNames);
    hasMore = page.HasMoreDeliveryStreams === true && pageNames.length > 0;
  }
  return names;
}

function isGone(error: unknown): boolean {
  return error instanceof Error && error.name === 'ResourceNotFoundException';
}

/** The streams that can receive the logs of a web ACL. */
export async function listFirehoseDestinations(
  client: FirehoseClient,
): Promise<FirehoseDestinationDto[]> {
  const names = (await listStreamNames(client)).filter((name) => name.startsWith(LOG_NAME_PREFIX));
  const streams = await readEach(names, async (name): Promise<FirehoseDestinationDto[]> => {
    try {
      const { DeliveryStreamDescription: stream } = await client.send(
        new DescribeDeliveryStreamCommand({ DeliveryStreamName: name }),
      );
      const status = stream?.DeliveryStreamStatus ?? null;
      return [{ name, arn: stream?.DeliveryStreamARN ?? '', status }];
    } catch (error) {
      // Deleted since the list was read
      if (isGone(error)) return [];
      throw error;
    }
  });
  return streams.flat();
}
