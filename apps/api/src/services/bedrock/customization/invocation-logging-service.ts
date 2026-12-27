import { isDeepStrictEqual } from 'node:util';
import {
  DeleteModelInvocationLoggingConfigurationCommand,
  GetModelInvocationLoggingConfigurationCommand,
  type LoggingConfig,
  PutModelInvocationLoggingConfigurationCommand,
  type S3Config,
} from '@aws-sdk/client-bedrock';
import { DescribeLogGroupsCommand, type LogGroup } from '@aws-sdk/client-cloudwatch-logs';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import type { BedrockContext } from '../bedrock-context.js';

const LOGGING_SUBJECT = 'The model invocation logging settings';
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

/** The configuration to save. A location that does not change goes in as it is stored. */
export function toLoggingConfig(
  settings: InvocationLoggingDto,
  stored: LoggingConfig = {},
): LoggingConfig {
  const { s3Uri, cloudWatch, dataTypes } = settings;
  const toLocation = (uri: string | null, storedLocation: S3Config | undefined) => {
    if (uri === toS3Uri(storedLocation)) return storedLocation;
    return uri ? toS3Config(uri) : undefined;
  };
  return {
    s3Config: toLocation(s3Uri, stored.s3Config),
    cloudWatchConfig: cloudWatch
      ? {
          logGroupName: cloudWatch.logGroupName,
          roleArn: cloudWatch.roleArn,
          largeDataDeliveryS3Config: toLocation(
            cloudWatch.largeDataS3Uri,
            stored.cloudWatchConfig?.largeDataDeliveryS3Config,
          ),
        }
      : undefined,
    textDataDeliveryEnabled: dataTypes.text,
    imageDataDeliveryEnabled: dataTypes.image,
    embeddingDataDeliveryEnabled: dataTypes.embedding,
    videoDataDeliveryEnabled: dataTypes.video,
    audioDataDeliveryEnabled: dataTypes.audio,
  };
}

/**
 * What the user changed in the settings the form was opened with, applied to the current ones. A
 * save is refused when logging was turned on or off elsewhere, when a destination was changed on both
 * sides, or when no destination would be left.
 */
export function applyLoggingEdit(
  current: InvocationLoggingDto | null,
  loaded: InvocationLoggingDto | null,
  desired: InvocationLoggingDto,
): InvocationLoggingDto {
  if (!current && !loaded) return desired;
  if (!current || !loaded) throw changedSinceOpenedError(LOGGING_SUBJECT);
  const pick = <Value>(currentValue: Value, loadedValue: Value, desiredValue: Value): Value =>
    isDeepStrictEqual(loadedValue, desiredValue) ? currentValue : desiredValue;
  const isIncluded = (type: keyof InvocationLoggingDataTypes) =>
    pick(current.dataTypes[type], loaded.dataTypes[type], desired.dataTypes[type]);
  // CloudWatch Logs goes as one: the log group, the role and the location for large data
  const isChangedOnBothSides = (destination: 's3Uri' | 'cloudWatch') =>
    !isDeepStrictEqual(desired[destination], loaded[destination]) &&
    !isDeepStrictEqual(desired[destination], current[destination]) &&
    !isDeepStrictEqual(current[destination], loaded[destination]);
  if (isChangedOnBothSides('s3Uri') || isChangedOnBothSides('cloudWatch')) {
    throw changedSinceOpenedError(LOGGING_SUBJECT);
  }
  const settings: InvocationLoggingDto = {
    s3Uri: pick(current.s3Uri, loaded.s3Uri, desired.s3Uri),
    cloudWatch: pick(current.cloudWatch, loaded.cloudWatch, desired.cloudWatch),
    dataTypes: {
      text: isIncluded('text'),
      image: isIncluded('image'),
      embedding: isIncluded('embedding'),
      video: isIncluded('video'),
      audio: isIncluded('audio'),
    },
  };
  if (!settings.s3Uri && !settings.cloudWatch) throw changedSinceOpenedError(LOGGING_SUBJECT);
  return settings;
}

async function readLoggingConfig(context: BedrockContext): Promise<LoggingConfig | undefined> {
  const response = await context
    .bedrock()
    .send(new GetModelInvocationLoggingConfigurationCommand({}));
  return response.loggingConfig;
}

/** Null when logging is off: the emulator then answers without a configuration. */
export async function getInvocationLogging(
  context: BedrockContext,
): Promise<InvocationLoggingDto | null> {
  const config = await readLoggingConfig(context);
  return config ? toInvocationLoggingDto(config) : null;
}

export interface SaveInvocationLoggingInput extends InvocationLoggingDto {
  /** The settings the form was opened with. Without them, the input replaces the current ones. */
  loaded?: InvocationLoggingDto | null;
}

/**
 * PutModelInvocationLoggingConfiguration replaces the whole configuration.
 *
 * With CloudWatch Logs, the log group and the role must both exist; the emulator answers 400
 * "Failed to validate permissions for log group" otherwise. The S3 bucket is not checked.
 */
export async function putInvocationLogging(
  context: BedrockContext,
  { loaded, ...desired }: SaveInvocationLoggingInput,
): Promise<void> {
  const stored = await readLoggingConfig(context);
  const settings =
    loaded === undefined
      ? desired
      : applyLoggingEdit(stored ? toInvocationLoggingDto(stored) : null, loaded, desired);
  await context.bedrock().send(
    new PutModelInvocationLoggingConfigurationCommand({
      loggingConfig: toLoggingConfig(settings, stored),
    }),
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
