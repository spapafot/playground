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

/** The sign-ins and other events that threat protection evaluates. */
const USER_ACTIVITY: EventSourceName = 'userAuthEvents';

function toDestination(configuration: LogConfigurationType | undefined): LogDestination | null {
  const logGroupArn = configuration?.CloudWatchLogsConfiguration?.LogGroupArn;
  if (logGroupArn) return { type: 'LOG_GROUP', arn: logGroupArn };
  const bucketArn = configuration?.S3Configuration?.BucketArn;
  if (bucketArn) return { type: 'S3_BUCKET', arn: bucketArn };
  const streamArn = configuration?.FirehoseConfiguration?.StreamArn;
  return streamArn ? { type: 'FIREHOSE_STREAM', arn: streamArn } : null;
}

function toConfiguration({ type, arn }: LogDestination): LogConfigurationType {
  return {
    EventSource: USER_ACTIVITY,
    LogLevel: 'INFO',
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

/** Null while the user pool does not export its user activity. */
export async function getUserActivityLogDestination(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<LogDestination | null> {
  const configurations = await readConfigurations(client, userPoolId);
  return toDestination(configurations.find(({ EventSource }) => EventSource === USER_ACTIVITY));
}

/**
 * SetLogDeliveryConfiguration replaces the list, so the other logs go along: the console does not
 * show the ones about undelivered messages, but the CLI can set them.
 */
export async function setUserActivityLogDestination(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  destination: LogDestination | null,
): Promise<void> {
  const configurations = await readConfigurations(client, userPoolId);
  await client.send(
    new SetLogDeliveryConfigurationCommand({
      UserPoolId: userPoolId,
      LogConfigurations: [
        ...configurations.filter(({ EventSource }) => EventSource !== USER_ACTIVITY),
        ...(destination ? [toConfiguration(destination)] : []),
      ],
    }),
  );
}
