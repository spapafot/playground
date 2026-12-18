import {
  CancelMessageMoveTaskCommand,
  ListMessageMoveTasksCommand,
  type ListMessageMoveTasksResultEntry,
  paginateListDeadLetterSourceQueues,
  type SQSClient,
  StartMessageMoveTaskCommand,
} from '@aws-sdk/client-sqs';

/** The most tasks SQS returns: it only keeps the recent ones of a queue. */
const MAX_LISTED_TASKS = 10;

export interface MessageMoveTask {
  /** Only a running task has a handle, which is what cancelling needs. */
  taskHandle: string | null;
  status: string;
  sourceArn: string;
  /** Null when the messages go back to the queues they came from. */
  destinationArn: string | null;
  maxMessagesPerSecond: number | null;
  messagesMoved: number;
  messagesToMove: number | null;
  failureReason: string | null;
  startedAt: string | null;
}

export interface StartMessageMoveTaskInput {
  destinationArn?: string;
  maxMessagesPerSecond?: number;
}

export function toMessageMoveTask(entry: ListMessageMoveTasksResultEntry): MessageMoveTask {
  return {
    taskHandle: entry.TaskHandle ?? null,
    status: entry.Status ?? '',
    sourceArn: entry.SourceArn ?? '',
    destinationArn: entry.DestinationArn ?? null,
    maxMessagesPerSecond: entry.MaxNumberOfMessagesPerSecond ?? null,
    messagesMoved: entry.ApproximateNumberOfMessagesMoved ?? 0,
    messagesToMove: entry.ApproximateNumberOfMessagesToMove ?? null,
    failureReason: entry.FailureReason ?? null,
    startedAt: entry.StartedTimestamp ? new Date(entry.StartedTimestamp).toISOString() : null,
  };
}

export async function listMessageMoveTasks(
  client: SQSClient,
  queueArn: string,
): Promise<MessageMoveTask[]> {
  const response = await client.send(
    new ListMessageMoveTasksCommand({ SourceArn: queueArn, MaxResults: MAX_LISTED_TASKS }),
  );
  return (response.Results ?? []).map(toMessageMoveTask);
}

export async function startMessageMoveTask(
  client: SQSClient,
  queueArn: string,
  input: StartMessageMoveTaskInput,
): Promise<string> {
  const response = await client.send(
    new StartMessageMoveTaskCommand({
      SourceArn: queueArn,
      DestinationArn: input.destinationArn,
      MaxNumberOfMessagesPerSecond: input.maxMessagesPerSecond,
    }),
  );
  return response.TaskHandle ?? '';
}

/** Returns how many messages had moved when the task was cancelled. */
export async function cancelMessageMoveTask(
  client: SQSClient,
  taskHandle: string,
): Promise<number> {
  const response = await client.send(new CancelMessageMoveTaskCommand({ TaskHandle: taskHandle }));
  return response.ApproximateNumberOfMessagesMoved ?? 0;
}

/** The URLs of the queues that use this queue as their dead-letter queue. */
export async function listDeadLetterSourceUrls(
  client: SQSClient,
  queueUrl: string,
): Promise<string[]> {
  const queueUrls: string[] = [];
  for await (const page of paginateListDeadLetterSourceQueues({ client }, { QueueUrl: queueUrl })) {
    queueUrls.push(...(page.queueUrls ?? []));
  }
  return queueUrls;
}
