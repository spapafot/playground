import { request } from '../../../api/client';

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

export interface StartRedriveInput {
  destinationArn?: string;
  maxMessagesPerSecond?: number;
}

function tasksPath(queueName: string): string {
  return `/sqs/queues/${encodeURIComponent(queueName)}/message-move-tasks`;
}

export const redriveApi = {
  listTasks: async (queueName: string): Promise<MessageMoveTask[]> => {
    const body = await request<{ messageMoveTasks: MessageMoveTask[] }>(tasksPath(queueName));
    return body.messageMoveTasks;
  },

  startTask: (queueName: string, input: StartRedriveInput): Promise<{ taskHandle: string }> =>
    request<{ taskHandle: string }>(tasksPath(queueName), { method: 'POST', body: input }),

  cancelTask: (queueName: string, taskHandle: string): Promise<{ messagesMoved: number }> =>
    request<{ messagesMoved: number }>(`${tasksPath(queueName)}/cancel`, {
      method: 'POST',
      body: { taskHandle },
    }),

  /** The queues that use this queue as their dead-letter queue. */
  listSourceQueues: async (queueName: string): Promise<string[]> => {
    const body = await request<{ queueNames: string[] }>(
      `/sqs/queues/${encodeURIComponent(queueName)}/dead-letter-sources`,
    );
    return body.queueNames;
  },
};
