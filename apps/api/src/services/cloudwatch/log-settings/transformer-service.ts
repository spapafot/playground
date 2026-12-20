import {
  DeleteTransformerCommand,
  GetTransformerCommand,
  type Processor,
  PutTransformerCommand,
  TestTransformerCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { type LogSettingsClients, describeLogGroup, toIsoTime } from './log-settings-clients.js';

export interface Transformer {
  /** The processors in order, as PutTransformer takes them. */
  processors: Processor[];
  creationTime: string | null;
  lastModifiedTime: string | null;
}

export interface TransformedEvent {
  eventNumber: number;
  message: string;
  transformedMessage: string;
}

export function createTransformerService(clients: LogSettingsClients) {
  /** GetTransformer answers an empty processor list for a group without a transformer. */
  async function getTransformer(logGroupName: string): Promise<Transformer | null> {
    await describeLogGroup(clients.logs(), logGroupName);
    const response = await clients
      .logs()
      .send(new GetTransformerCommand({ logGroupIdentifier: logGroupName }));
    const processors = response.transformerConfig ?? [];
    if (processors.length === 0) return null;
    return {
      processors,
      creationTime: toIsoTime(response.creationTime),
      lastModifiedTime: toIsoTime(response.lastModifiedTime),
    };
  }

  async function putTransformer(logGroupName: string, processors: Processor[]): Promise<void> {
    await clients.logs().send(
      new PutTransformerCommand({
        logGroupIdentifier: logGroupName,
        transformerConfig: processors,
      }),
    );
  }

  async function deleteTransformer(logGroupName: string): Promise<void> {
    await clients.logs().send(new DeleteTransformerCommand({ logGroupIdentifier: logGroupName }));
  }

  async function testTransformer(
    processors: Processor[],
    logEventMessages: string[],
  ): Promise<TransformedEvent[]> {
    const response = await clients
      .logs()
      .send(new TestTransformerCommand({ transformerConfig: processors, logEventMessages }));
    return (response.transformedLogs ?? []).map((log) => ({
      eventNumber: log.eventNumber ?? 0,
      message: log.eventMessage ?? '',
      transformedMessage: log.transformedEventMessage ?? '',
    }));
  }

  return { getTransformer, putTransformer, deleteTransformer, testTransformer };
}

export type TransformerService = ReturnType<typeof createTransformerService>;
