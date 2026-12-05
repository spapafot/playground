import {
  DeleteModelInvocationLoggingConfigurationCommand,
  GetModelInvocationLoggingConfigurationCommand,
  type LoggingConfig,
  PutModelInvocationLoggingConfigurationCommand,
  type S3Config,
} from '@aws-sdk/client-bedrock';
import { DescribeLogGroupsCommand, type LogGroup } from '@aws-sdk/client-cloudwatch-logs';
import type { BedrockContext } from '../bedrock-context.js';

const S3_SCHEME = 's3://';
const TRAILING_SLASHES = /\/+$/;

/** Which kinds of request and response data the logs include. */
export interface InvocationLoggingDataTypes {
  text: boolean;
  image: boolean;
  embedding: boolean;
  video: boolean;
  /** Not in the console's form; kept so a save does not turn it off. */
  audio: boolean;
}

export interface CloudWatchLoggingDto {
  logGroupName: string;
  roleArn: string;
  /** s3://bucket/prefix for log records too large for CloudWatch Logs. */
  largeDataS3Uri: string | null;
}

/** The saved configuration. S3 locations are s3://bucket/prefix URIs. */
export interface InvocationLoggingDto {
  s3Uri: string | null;
  cloudWatch: CloudWatchLoggingDto | null;
  dataTypes: InvocationLoggingDataTypes;
}

export interface LogGroupDto {
  name: string;
  arn: string | null;
  creationTime: string | null;
}

/** "s3://bucket/logs/" is bucket "bucket", prefix "logs"; Bedrock adds the "/" itself. */
export function toS3Config(uri: string): S3Config {
  const path = uri.startsWith(S3_SCHEME) ? uri.slice(S3_SCHEME.length) : uri;
  const slash = path.indexOf('/');
  const bucketName = slash === -1 ? path : path.slice(0, slash);
  const keyPrefix = slash === -1 ? '' : path.slice(slash + 1).replace(TRAILING_SLASHES, '');
  return keyPrefix ? { bucketName, keyPrefix } : { bucketName };
}

export function toS3Uri(config: S3Config | undefined): string | null {
  if (!config?.bucketName) return null;
  return `${S3_SCHEME}${config.bucketName}/${config.keyPrefix ?? ''}`;
}

export function toInvocationLoggingDto(config: LoggingConfig): InvocationLoggingDto {
  const cloudWatch = config.cloudWatchConfig;
  return {
    s3Uri: toS3Uri(config.s3Config),
    cloudWatch: cloudWatch?.logGroupName
      ? {
          logGroupName: cloudWatch.logGroupName,
          roleArn: cloudWatch.roleArn ?? '',
          largeDataS3Uri: toS3Uri(cloudWatch.largeDataDeliveryS3Config),
        }
      : null,
    // The emulator lists only the flags that are on
    dataTypes: {
      text: config.textDataDeliveryEnabled ?? false,
      image: config.imageDataDeliveryEnabled ?? false,
      embedding: config.embeddingDataDeliveryEnabled ?? false,
      video: config.videoDataDeliveryEnabled ?? false,
      audio: config.audioDataDeliveryEnabled ?? false,
    },
  };
}

export function toLoggingConfig(input: InvocationLoggingDto): LoggingConfig {
  return {
    s3Config: input.s3Uri ? toS3Config(input.s3Uri) : undefined,
    cloudWatchConfig: input.cloudWatch
      ? {
          logGroupName: input.cloudWatch.logGroupName,
          roleArn: input.cloudWatch.roleArn,
          largeDataDeliveryS3Config: input.cloudWatch.largeDataS3Uri
            ? toS3Config(input.cloudWatch.largeDataS3Uri)
            : undefined,
        }
      : undefined,
    textDataDeliveryEnabled: input.dataTypes.text,
    imageDataDeliveryEnabled: input.dataTypes.image,
    embeddingDataDeliveryEnabled: input.dataTypes.embedding,
    videoDataDeliveryEnabled: input.dataTypes.video,
    audioDataDeliveryEnabled: input.dataTypes.audio,
  };
}

/** Null when logging is off: the emulator then answers without a configuration. */
export async function getInvocationLogging(
  context: BedrockContext,
): Promise<InvocationLoggingDto | null> {
  const response = await context
    .bedrock()
    .send(new GetModelInvocationLoggingConfigurationCommand({}));
  return response.loggingConfig ? toInvocationLoggingDto(response.loggingConfig) : null;
}

/**
 * With CloudWatch Logs, the log group and the role must both exist; the emulator answers 400
 * "Failed to validate permissions for log group" otherwise. The S3 bucket is not checked.
 */
export async function putInvocationLogging(
  context: BedrockContext,
  input: InvocationLoggingDto,
): Promise<void> {
  await context
    .bedrock()
    .send(
      new PutModelInvocationLoggingConfigurationCommand({ loggingConfig: toLoggingConfig(input) }),
    );
}

export async function deleteInvocationLogging(context: BedrockContext): Promise<void> {
  await context.bedrock().send(new DeleteModelInvocationLoggingConfigurationCommand({}));
}

function toLogGroupDto(logGroup: LogGroup): LogGroupDto {
  return {
    name: logGroup.logGroupName ?? '',
    arn: logGroup.logGroupArn ?? null,
    creationTime:
      logGroup.creationTime === undefined ? null : new Date(logGroup.creationTime).toISOString(),
  };
}

/** For the log group picker: every log group, in the order CloudWatch Logs lists them. */
export async function listLogGroups(context: BedrockContext): Promise<LogGroupDto[]> {
  const logGroups: LogGroupDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.logs().send(new DescribeLogGroupsCommand({ nextToken }));
    logGroups.push(...(response.logGroups ?? []).map(toLogGroupDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return logGroups;
}
