import { type FirehoseClient, ListDeliveryStreamsCommand } from '@aws-sdk/client-firehose';

export interface FirehoseStreamDto {
  name: string;
}

const LIST_LIMIT = 100;

export function createFirehoseService(getClient: () => FirehoseClient) {
  /** Firehose lists names only, and goes on after the last name of the page before. */
  async function listFirehoseStreams(): Promise<FirehoseStreamDto[]> {
    const names: string[] = [];
    let hasMore = true;
    while (hasMore) {
      const page = await getClient().send(
        new ListDeliveryStreamsCommand({
          Limit: LIST_LIMIT,
          ExclusiveStartDeliveryStreamName: names.at(-1),
        }),
      );
      const pageNames = page.DeliveryStreamNames ?? [];
      names.push(...pageNames);
      hasMore = page.HasMoreDeliveryStreams === true && pageNames.length > 0;
    }
    return names.map((name) => ({ name }));
  }

  async function countFirehoseStreams(): Promise<number> {
    return (await listFirehoseStreams()).length;
  }

  return { listFirehoseStreams, countFirehoseStreams };
}

export type FirehoseService = ReturnType<typeof createFirehoseService>;
