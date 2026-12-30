import {
  CreateDeliveryStreamCommand,
  type CreateDeliveryStreamCommandInput,
  type ExtendedS3DestinationConfiguration,
  type HttpEndpointDestinationConfiguration,
} from '@aws-sdk/client-firehose';
import type { TagMap } from '../shared/save-tags.js';
import type {
  BackupDto,
  DestinationSettings,
  HttpDestinationDto,
  S3DeliveryDto,
  S3DestinationDto,
} from './destination.js';
import {
  toBufferingHints,
  toEndpoint,
  toLoggingOptions,
  toRequestConfiguration,
  toS3Delivery,
} from './destination-input.js';
import type { FirehoseContext } from './firehose-common.js';
import { assertFunctionForKeys } from './function-keys.js';
import {
  changeProcessing,
  toRecordFormatProcessors,
  type TransformationDto,
  toTransformationProcessors,
} from './processors.js';
import { usageOf, withStreamPermissions } from './stream-permissions.js';

export interface EncryptionInput {
  isEnabled: boolean;
  /** Null for the key that Firehose owns. */
  keyArn: string | null;
}

/** The access key goes in only: Firehose never tells it again. */
export type HttpDestinationInput = HttpDestinationDto & { accessKey?: string };

export interface CreateFirehoseStreamInput {
  name: string;
  roleArn: string;
  /** Null for Direct PUT. */
  sourceStreamArn: string | null;
  destination: S3DestinationDto | HttpDestinationInput;
  transformation: TransformationDto;
  backup: BackupDto;
  hasErrorLogging: boolean;
  /** Only for Direct PUT. */
  encryption?: EncryptionInput;
  tags?: TagMap;
}

const LOG_STREAM_NAME = 'DestinationDelivery';

/** The names that the console gives. */
export function defaultLogging(streamName: string) {
  return {
    logGroupName: `/aws/kinesisfirehose/${streamName}`,
    logStreamName: LOG_STREAM_NAME,
  };
}

const isRecordDelivery = (backup: BackupDto): backup is BackupDto & { settings: S3DeliveryDto } =>
  backup.settings !== null;

function toLogging({ name, hasErrorLogging }: CreateFirehoseStreamInput) {
  return hasErrorLogging
    ? toLoggingOptions({ isEnabled: true, ...defaultLogging(name) })
    : { Enabled: false };
}

function toS3Configuration(
  input: CreateFirehoseStreamInput,
  destination: S3DestinationDto,
): ExtendedS3DestinationConfiguration {
  const { roleArn, backup } = input;
  return {
    ...toS3Delivery(destination),
    RoleARN: roleArn,
    FileExtension: destination.fileExtension,
    CustomTimeZone: destination.timeZone,
    CloudWatchLoggingOptions: toLogging(input),
    ProcessingConfiguration: changeProcessing(
      [],
      {},
      {
        ...toTransformationProcessors(input.transformation),
        ...toRecordFormatProcessors(destination),
      },
    ),
    ...(destination.isPartitioned && {
      DynamicPartitioningConfiguration: {
        Enabled: true,
        RetryOptions: { DurationInSeconds: destination.partitioningRetrySeconds ?? undefined },
      },
    }),
    ...(isRecordDelivery(backup) && {
      S3BackupMode: 'Enabled' as const,
      S3BackupConfiguration: { ...toS3Delivery(backup.settings), RoleARN: roleArn },
    }),
  };
}

function toHttpConfiguration(
  input: CreateFirehoseStreamInput,
  destination: HttpDestinationInput,
): HttpEndpointDestinationConfiguration {
  const { roleArn, backup } = input;
  return {
    EndpointConfiguration: toEndpoint(destination, destination.accessKey),
    RequestConfiguration: toRequestConfiguration(destination),
    BufferingHints: toBufferingHints(destination),
    RetryOptions: { DurationInSeconds: destination.retrySeconds },
    RoleARN: roleArn,
    CloudWatchLoggingOptions: toLogging(input),
    ProcessingConfiguration: changeProcessing(
      [],
      {},
      toTransformationProcessors(input.transformation),
    ),
    S3BackupMode: backup.mode === 'AllData' ? 'AllData' : 'FailedDataOnly',
    // Firehose itself asks for the backup of an HTTP endpoint when it is missing
    S3Configuration: backup.settings
      ? { ...toS3Delivery(backup.settings), RoleARN: roleArn }
      : undefined,
  };
}

function toCreateInput(input: CreateFirehoseStreamInput): CreateDeliveryStreamCommandInput {
  const { destination, sourceStreamArn, encryption, tags = {} } = input;
  return {
    DeliveryStreamName: input.name,
    ...(sourceStreamArn === null
      ? { DeliveryStreamType: 'DirectPut' }
      : {
          DeliveryStreamType: 'KinesisStreamAsSource',
          KinesisStreamSourceConfiguration: {
            KinesisStreamARN: sourceStreamArn,
            RoleARN: input.roleArn,
          },
        }),
    ...(destination.type === 'S3'
      ? { ExtendedS3DestinationConfiguration: toS3Configuration(input, destination) }
      : { HttpEndpointDestinationConfiguration: toHttpConfiguration(input, destination) }),
    ...(encryption?.isEnabled && {
      DeliveryStreamEncryptionConfigurationInput: toEncryptionInput(encryption.keyArn),
    }),
    ...(Object.keys(tags).length > 0 && { Tags: toTagList(tags) }),
  };
}

export function toEncryptionInput(keyArn: string | null) {
  return keyArn === null
    ? { KeyType: 'AWS_OWNED_CMK' as const }
    : { KeyType: 'CUSTOMER_MANAGED_CMK' as const, KeyARN: keyArn };
}

export function toTagList(tags: TagMap) {
  return Object.entries(tags).map(([key, value]) => ({ Key: key, Value: value }));
}

export async function createFirehoseStream(
  context: FirehoseContext,
  input: CreateFirehoseStreamInput,
): Promise<{ name: string }> {
  assertFunctionForKeys(input);
  const { name, roleArn, sourceStreamArn } = input;
  const settings: DestinationSettings = {
    destination: input.destination,
    transformation: input.transformation,
    backup: input.backup,
    errorLogging: null,
    roleArn,
    backupRoleArn: roleArn,
    functionRoleArn: roleArn,
  };
  const usage = usageOf(settings, { sourceStreamArn });
  await withStreamPermissions(context, { roleArn, streamName: name, usage }, () =>
    context.firehose().send(new CreateDeliveryStreamCommand(toCreateInput(input))),
  );
  return { name };
}
