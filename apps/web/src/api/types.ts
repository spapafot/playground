export type ConnectionStatus = 'connected' | 'disconnected';

export interface Health {
  status: ConnectionStatus;
  endpoint: string;
  region: string;
  /** The emulator's CA certificate on this computer, for the commands that a page shows. */
  caFile: string;
  accountId: string | null;
  /** ARN of the identity whose keys the API uses: a user, an assumed role or the root user. */
  userArn: string | null;
  error: string | null;
}

export interface ServiceSummary {
  id: string;
  name: string;
  resourceLabel: string;
  resourceCount: number | null;
}

export interface Bucket {
  name: string;
  region: string;
  creationDate: string | null;
  arn: string;
}

export type QueueType = 'Standard' | 'FIFO';

export interface QueueSummary {
  name: string;
  url: string;
  arn: string;
  type: QueueType;
  createdTimestamp: string | null;
  lastModifiedTimestamp: string | null;
  messagesAvailable: number;
  messagesInFlight: number;
  messagesDelayed: number;
  encryption: string;
  /** Null for Standard queues, where the setting does not exist. */
  contentBasedDeduplication: boolean | null;
}

export interface QueueDetail extends QueueSummary {
  /** Raw SQS attribute names, for example VisibilityTimeout or RedrivePolicy. */
  attributes: Record<string, string>;
  tags: Record<string, string>;
}

export interface CreateQueueInput {
  name: string;
  /** Raw SQS attribute names, for example FifoQueue or VisibilityTimeout. */
  attributes?: Record<string, string>;
  tags?: Record<string, string>;
}

export interface UpdateQueueInput {
  /** Only the attributes that changed. */
  attributes: Record<string, string>;
  /** The complete tag set of the form. Left out when the tags did not change. */
  tags?: Record<string, string>;
  /** What the form was opened with: a save must not undo a change made elsewhere since. */
  loaded: Pick<QueueDetail, 'attributes' | 'tags'>;
}

export interface CreatedQueue {
  name: string;
  url: string;
}

export interface MessageAttributeInput {
  dataType: string;
  stringValue: string;
}

export interface SendMessageInput {
  body: string;
  delaySeconds?: number;
  messageGroupId?: string;
  messageDeduplicationId?: string;
  attributes?: Record<string, MessageAttributeInput>;
}

export interface SentMessage {
  messageId: string;
}

export interface ReceiveMessagesInput {
  maxMessages: number;
  waitTimeSeconds: number;
  visibilityTimeout?: number;
}

export interface ReceivedMessageAttribute {
  dataType: string;
  stringValue: string | null;
}

export interface ReceivedMessage {
  messageId: string;
  receiptHandle: string;
  body: string;
  md5OfBody: string;
  sentTimestamp: string | null;
  receiveCount: number;
  /** System attributes such as SenderId and ApproximateFirstReceiveTimestamp (epoch ms). */
  attributes: Record<string, string>;
  messageAttributes: Record<string, ReceivedMessageAttribute>;
}
