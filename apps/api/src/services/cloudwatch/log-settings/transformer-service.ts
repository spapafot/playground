import {
  DeleteTransformerCommand,
  GetTransformerCommand,
  type Processor,
  PutTransformerCommand,
  TestTransformerCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { assertLoadedState } from '../../shared/loaded-state.js';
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

  /** `loaded` is the list of processors that the form was opened with, null for none. */
  async function putTransformer(
    logGroupName: string,
    processors: Processor[],
    loaded?: Processor[] | null,
  ): Promise<void> {
    if (loaded !== undefined) {
      const current = await getTransformer(logGroupName);
      assertLoadedState(`The transformer of ${logGroupName}`, loaded, current?.processors ?? null);
    }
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
