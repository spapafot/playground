import {
  type Consumer,
  type ConsumerStatus,
  DeregisterStreamConsumerCommand,
  paginateListStreamConsumers,
  RegisterStreamConsumerCommand,
} from '@aws-sdk/client-kinesis';
import { readEach } from '../shared/read-each.js';
import { isGone, type KinesisContext } from './kinesis-common.js';
import { readPolicyText } from './sharing-policy-service.js';
import { readStream } from './streams-service.js';

export interface StreamConsumerDto {
  name: string;
  arn: string;
  status: ConsumerStatus | null;
  createdAt: string | null;
  hasSharingPolicy: boolean;
}

export async function listStreamConsumers(
  context: KinesisContext,
  streamName: string,
): Promise<StreamConsumerDto[]> {
  const { arn } = await readStream(context, streamName);
  const consumers: Consumer[] = [];
  const pages = paginateListStreamConsumers({ client: context.kinesis() }, { StreamARN: arn });
  for await (const page of pages) consumers.push(...(page.Consumers ?? []));
  const items = await readEach(consumers, async (consumer): Promise<StreamConsumerDto[]> => {
    const consumerArn = consumer.ConsumerARN ?? '';
    try {
      return [
        {
          name: consumer.ConsumerName ?? '',
          arn: consumerArn,
          status: consumer.ConsumerStatus ?? null,
          createdAt: consumer.ConsumerCreationTimestamp?.toISOString() ?? null,
          hasSharingPolicy: (await readPolicyText(context, consumerArn)) !== null,
        },
      ];
    } catch (error) {
      // Deregistered since the list was read
      if (isGone(error)) return [];
      throw error;
    }
  });
  return items.flat();
}

/** The ARN ends with the name and the registration time, "<name>:<seconds>". */
export async function resolveConsumerArn(
  context: KinesisContext,
  streamName: string,
  consumerId: string,
): Promise<string> {
  const { arn } = await readStream(context, streamName);
  return `${arn}/consumer/${consumerId}`;
}

export async function registerStreamConsumer(
  context: KinesisContext,
  streamName: string,
  consumerName: string,
): Promise<{ name: string }> {
  const { arn } = await readStream(context, streamName);
  await context
    .kinesis()
    .send(new RegisterStreamConsumerCommand({ StreamARN: arn, ConsumerName: consumerName }));
  return { name: consumerName };
}

export async function deregisterStreamConsumer(
  context: KinesisContext,
  streamName: string,
  consumerId: string,
): Promise<void> {
  const arn = await resolveConsumerArn(context, streamName, consumerId);
  await context.kinesis().send(new DeregisterStreamConsumerCommand({ ConsumerARN: arn }));
}
