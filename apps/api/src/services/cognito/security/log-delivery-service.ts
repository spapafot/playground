import {
  type CognitoIdentityProviderClient,
  type EventSourceName,
  GetLogDeliveryConfigurationCommand,
  type LogConfigurationType,
  SetLogDeliveryConfigurationCommand,
} from '@aws-sdk/client-cognito-identity-provider';

export type LogDestinationType = 'LOG_GROUP' | 'S3_BUCKET' | 'FIREHOSE_STREAM';

export interface LogDestination {
  type: LogDestinationType;
  arn: string;
}

/** Null for logs that the user pool does not send. */
export interface LogDelivery {
  /** Sign-ins and other events that threat protection evaluates. */
  userActivity: LogDestination | null;
  /** Email and SMS messages that could not be delivered. Only a log group can take these. */
  messageDelivery: LogDestination | null;
}

const EVENT_SOURCES: Record<keyof LogDelivery, EventSourceName> = {
  userActivity: 'userAuthEvents',
  messageDelivery: 'userNotification',
};

function toDestination(configuration: LogConfigurationType | undefined): LogDestination | null {
  const logGroupArn = configuration?.CloudWatchLogsConfiguration?.LogGroupArn;
  if (logGroupArn) return { type: 'LOG_GROUP', arn: logGroupArn };
  const bucketArn = configuration?.S3Configuration?.BucketArn;
  if (bucketArn) return { type: 'S3_BUCKET', arn: bucketArn };
  const streamArn = configuration?.FirehoseConfiguration?.StreamArn;
  return streamArn ? { type: 'FIREHOSE_STREAM', arn: streamArn } : null;
}

function toConfiguration(
  source: keyof LogDelivery,
  { type, arn }: LogDestination,
): LogConfigurationType {
  return {
    EventSource: EVENT_SOURCES[source],
    LogLevel: source === 'userActivity' ? 'INFO' : 'ERROR',
    ...(type === 'LOG_GROUP' && { CloudWatchLogsConfiguration: { LogGroupArn: arn } }),
    ...(type === 'S3_BUCKET' && { S3Configuration: { BucketArn: arn } }),
    ...(type === 'FIREHOSE_STREAM' && { FirehoseConfiguration: { StreamArn: arn } }),
  };
}

async function readConfigurations(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<LogConfigurationType[]> {
  const { LogDeliveryConfiguration: delivery } = await client.send(
    new GetLogDeliveryConfigurationCommand({ UserPoolId: userPoolId }),
  );
  return delivery?.LogConfigurations ?? [];
}

export async function getLogDelivery(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<LogDelivery> {
  const configurations = await readConfigurations(client, userPoolId);
  const find = (source: keyof LogDelivery) =>
    toDestination(configurations.find(({ EventSource }) => EventSource === EVENT_SOURCES[source]));
  return { userActivity: find('userActivity'), messageDelivery: find('messageDelivery') };
}

/** SetLogDeliveryConfiguration replaces the list, so the logs that did not change go along. */
export async function updateLogDelivery(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  changes: Partial<LogDelivery>,
): Promise<void> {
  const changed = (Object.keys(EVENT_SOURCES) as (keyof LogDelivery)[]).filter(
    (source) => changes[source] !== undefined,
  );
  const changedSources = changed.map((source) => EVENT_SOURCES[source]);
  const kept = (await readConfigurations(client, userPoolId)).filter(
    ({ EventSource }) => EventSource === undefined || !changedSources.includes(EventSource),
  );
  const configurations = changed.flatMap((source) => {
    const destination = changes[source];
    return destination ? [toConfiguration(source, destination)] : [];
  });
  await client.send(
    new SetLogDeliveryConfigurationCommand({
      UserPoolId: userPoolId,
      LogConfigurations: [...kept, ...configurations],
    }),
  );
}
