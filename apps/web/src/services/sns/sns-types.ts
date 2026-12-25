export type TopicType = 'Standard' | 'FIFO';
export type SubscriptionStatus = 'Confirmed' | 'Pending confirmation' | 'Deleted';
export type PublishAttributeType = 'String' | 'String.Array' | 'Number' | 'Binary';
export type FilterPolicyScope = 'MessageAttributes' | 'MessageBody';
export type SubscriptionProtocol =
  'firehose' | 'sqs' | 'lambda' | 'email' | 'email-json' | 'http' | 'https' | 'application' | 'sms';

export type LoggingProtocol = 'Lambda' | 'SQS' | 'HTTP' | 'Application' | 'Firehose';

/** The delivery status logging of one protocol of a topic. */
export interface DeliveryLogging {
  protocol: LoggingProtocol;
  successRoleArn: string | null;
  failureRoleArn: string | null;
  /** Percentage of successful deliveries that are logged. */
  successSampleRate: number | null;
}

export interface DeliveryLoggingRoles {
  successRoleArn: string;
  failureRoleArn: string;
}

export interface TopicSummary {
  name: string;
  arn: string;
  type: TopicType;
}

export interface TopicDetail extends TopicSummary {
  displayName: string;
  owner: string;
  subscriptionsConfirmed: number;
  subscriptionsPending: number;
  /** Null for Standard topics, where the setting does not exist. */
  contentBasedDeduplication: boolean | null;
  /** "MessageGroup" or "Topic" on FIFO topics, null on Standard topics. */
  fifoThroughputScope: string | null;
  /** In bytes. */
  maximumMessageSize: number;
  kmsMasterKeyId: string | null;
  /** "Active" or "PassThrough"; null when never set, which behaves as PassThrough. */
  tracingConfig: string | null;
  /** Raw JSON strings as SNS returns them. */
  policy: string | null;
  deliveryPolicy: string | null;
  effectiveDeliveryPolicy: string | null;
  deliveryLogging: DeliveryLogging[];
  /** How long a FIFO topic keeps its messages for replay; null without an archive policy. */
  archiveRetentionDays: number | null;
  /** The earliest message a replay can start from. */
  archiveBeginsAt: string | null;
  tags: Record<string, string>;
}

export interface SubscriptionSummary {
  /** Null while the subscription waits for confirmation: SNS lists it without an ARN. */
  arn: string | null;
  /** Last ARN segment, the console's subscription ID. Null without an ARN. */
  id: string | null;
  topicArn: string;
  protocol: string;
  endpoint: string;
  status: SubscriptionStatus;
  owner: string;
}

export interface SubscriptionDetail extends SubscriptionSummary {
  subscriptionPrincipal: string | null;
  filterPolicy: string | null;
  filterPolicyScope: FilterPolicyScope | null;
  rawMessageDelivery: boolean;
  redrivePolicy: string | null;
  /** The last replay of a FIFO topic's archived messages, as the raw ReplayPolicy JSON. */
  replayPolicy: string | null;
  replayStatus: string | null;
}

export type IntegrationType = 'alarm' | 'bucket' | 'pipe' | 'rule' | 'schedule';

/** A resource of another service that sends messages to a topic. */
export interface TopicIntegration {
  type: IntegrationType;
  name: string;
  /** The event bus of a rule or the group of a schedule; null for the other types. */
  parent: string | null;
}

/** A save must not undo what changed since the form was opened with the `loaded` state. */
export interface UpdateTopicInput {
  /** Only the attributes that changed. */
  attributes: Record<string, string>;
  /** The complete tag set of the form. Left out when the tags did not change. */
  tags?: Record<string, string>;
  loaded?: Partial<Pick<TopicDetail, 'policy' | 'deliveryPolicy' | 'tags'>>;
}

export interface TopicTagsInput {
  tags: Record<string, string>;
  loaded: Record<string, string>;
}

export interface UpdateSubscriptionInput {
  /** Only the attributes that changed. */
  attributes: Record<string, string>;
  loaded?: Partial<Pick<SubscriptionDetail, 'filterPolicy'>>;
}

export interface CreateTopicInput {
  name: string;
  /** Raw SNS attribute names, for example FifoTopic or DisplayName. */
  attributes?: Record<string, string>;
  tags?: Record<string, string>;
}

export interface CreatedResource {
  arn: string;
}

export interface PublishAttributeInput {
  name: string;
  type: PublishAttributeType;
  /** Binary values are base64 encoded. */
  value: string;
}

export interface PublishInput {
  subject?: string;
  message: string;
  messageStructure?: 'json';
  messageGroupId?: string;
  messageDeduplicationId?: string;
  attributes?: PublishAttributeInput[];
}

export interface PublishedMessage {
  messageId: string;
  sequenceNumber: string | null;
}

export interface CreateSubscriptionInput {
  topicArn: string;
  protocol: SubscriptionProtocol;
  endpoint: string;
  /** Raw SNS attribute names, for example FilterPolicy or RawMessageDelivery. */
  attributes?: Record<string, string>;
  /** Amazon SQS endpoints: add a queue policy statement that lets the topic send to it. */
  allowQueueAccess?: boolean;
  /** AWS Lambda endpoints: add a function policy statement that lets the topic invoke it. */
  allowFunctionInvoke?: boolean;
}
