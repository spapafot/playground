import { isDeepStrictEqual } from 'node:util';
import {
  type DeliveryStreamDescription,
  type ExtendedS3DestinationUpdate,
  type HttpEndpointDestinationUpdate,
  type Processor,
  StartDeliveryStreamEncryptionCommand,
  StopDeliveryStreamEncryptionCommand,
  TagDeliveryStreamCommand,
  UntagDeliveryStreamCommand,
  UpdateDestinationCommand,
} from '@aws-sdk/client-firehose';
import { assertLoadedState, changedSinceOpenedError } from '../shared/loaded-state.js';
import { saveTags, type TagsChange } from '../shared/save-tags.js';
import {
  defaultLogging,
  type EncryptionInput,
  type HttpDestinationInput,
  toEncryptionInput,
  toTagList,
} from './create-stream-service.js';
import type {
  BackupDto,
  DestinationDto,
  DestinationSettings,
  HttpDestinationDto,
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
import {
  activeProcessors,
  changeProcessing,
  toRecordFormatProcessors,
  type TransformationDto,
  toTransformationProcessors,
  withFunctionRole,
} from './processors.js';
import {
  joinUsages,
  usageOf,
  withdrawStreamPermissions,
  withStreamPermissions,
} from './stream-permissions.js';
import {
  describeStream,
  type FirehoseStreamDto,
  readStreamTags,
  toFirehoseStream,
} from './streams-service.js';

/** A section of the settings as a form sends it, with the one that the form was opened with. */
export interface SectionChange<Section> {
  value: Section;
  loaded?: Section;
}

/** The members that both kinds of destination have under the same name. */
type SharedUpdate = Pick<
  ExtendedS3DestinationUpdate & HttpEndpointDestinationUpdate,
  'RoleARN' | 'ProcessingConfiguration' | 'CloudWatchLoggingOptions'
>;
type DestinationUpdate =
  | { type: 'S3'; update: ExtendedS3DestinationUpdate }
  | { type: 'HttpEndpoint'; update: HttpEndpointDestinationUpdate };

const HTTP_BAD_REQUEST = 400;

function badRequest(message: string): Error {
  return Object.assign(new Error(message), {
    name: 'ValidationException',
    $metadata: { httpStatusCode: HTTP_BAD_REQUEST },
  });
}

/** What differs. A stored value that Firehose would refuse today doesn't block another change. */
function changedMembers<Members extends object>(before: Members, after: Members): Partial<Members> {
  return Object.fromEntries(
    Object.entries(after).filter(
      ([member, value]) => !isDeepStrictEqual(value, before[member as keyof Members]),
    ),
  ) as Partial<Members>;
}

function storedProcessors(description: DeliveryStreamDescription): Processor[] {
  const destination = description.Destinations?.[0];
  return activeProcessors(
    destination?.HttpEndpointDestinationDescription?.ProcessingConfiguration ??
      destination?.ExtendedS3DestinationDescription?.ProcessingConfiguration,
  );
}

const isStaleVersion = (error: unknown) =>
  error instanceof Error && error.name === 'ConcurrentModificationException';

/**
 * Firehose takes an update for the version that was read last. A change that comes between this read
 * and the update is answered like one that was made since the page was opened.
 */
async function sendUpdate(
  context: FirehoseContext,
  description: DeliveryStreamDescription,
  { type, update }: DestinationUpdate,
  subject: string,
): Promise<void> {
  try {
    await context.firehose().send(
      new UpdateDestinationCommand({
        DeliveryStreamName: description.DeliveryStreamName,
        CurrentDeliveryStreamVersionId: description.VersionId,
        DestinationId: description.Destinations?.[0]?.DestinationId,
        ...(type === 'S3'
          ? { ExtendedS3DestinationUpdate: update }
          : { HttpEndpointDestinationUpdate: update }),
      }),
    );
  } catch (error) {
    throw isStaleVersion(error) ? changedSinceOpenedError(subject) : error;
  }
}

function sourceOf(stream: FirehoseStreamDto, roleArn: string): string | null {
  const { kinesisSource } = stream;
  return kinesisSource?.roleArn === roleArn ? kinesisSource.streamArn : null;
}

interface SectionRules<Section> {
  /** In lower case for the message, for example "backup settings". */
  label: string;
  read: (stream: FirehoseStreamDto) => Section;
  /** The settings after the save, for the permissions of the role. */
  apply: (section: Section) => Partial<DestinationSettings>;
  /** Without members when there is nothing to save. */
  toUpdate: (stream: FirehoseStreamDto, processors: Processor[]) => DestinationUpdate;
}

async function saveSection<Section>(
  context: FirehoseContext,
  name: string,
  { value, loaded }: SectionChange<Section>,
  { label, read, apply, toUpdate }: SectionRules<Section>,
): Promise<void> {
  const description = await describeStream(context, name);
  const stream = toFirehoseStream(description);
  const subject = `The ${label} of ${name}`;
  assertLoadedState(subject, loaded, read(stream));
  const update = toUpdate(stream, storedProcessors(description));
  if (Object.keys(update.update).length === 0) return;
  const next: DestinationSettings = { ...stream, ...apply(value) };
  const roleArn = next.roleArn ?? '';
  const arns = { sourceStreamArn: sourceOf(stream, roleArn), streamArn: stream.arn };
  await withStreamPermissions(
    context,
    {
      roleArn,
      streamName: name,
      usage: joinUsages(usageOf(stream, arns), usageOf(next, arns)),
    },
    () => sendUpdate(context, description, update, subject),
  );
  if (roleArn !== stream.roleArn) await withdrawStreamPermissions(context, stream, roleArn);
}

function toSharedUpdate(destination: DestinationDto, update: SharedUpdate): DestinationUpdate {
  if (destination.type === 'Other') {
    throw badRequest(`Playground can't change a stream that delivers to ${destination.label}.`);
  }
  return { type: destination.type, update };
}

export function saveTransformation(
  context: FirehoseContext,
  name: string,
  change: SectionChange<TransformationDto>,
): Promise<void> {
  return saveSection(context, name, change, {
    label: 'transformation settings',
    read: ({ transformation }) => transformation,
    apply: (transformation) => ({ transformation }),
    toUpdate: ({ destination, transformation: current }, processors) => {
      const membersOf = (transformation: TransformationDto): SharedUpdate => ({
        ProcessingConfiguration: changeProcessing(
          processors,
          toTransformationProcessors(current),
          toTransformationProcessors(transformation),
        ),
      });
      return toSharedUpdate(
        destination,
        changedMembers(membersOf(current), membersOf(change.value)),
      );
    },
  });
}

function toS3Update(
  current: S3DestinationDto,
  value: S3DestinationDto,
  processors: Processor[],
): ExtendedS3DestinationUpdate {
  const membersOf = (settings: S3DestinationDto): ExtendedS3DestinationUpdate => ({
    ...toS3Delivery(settings),
    FileExtension: settings.fileExtension,
    CustomTimeZone: settings.timeZone,
    DynamicPartitioningConfiguration: {
      Enabled: settings.isPartitioned,
      ...(settings.partitioningRetrySeconds !== null && {
        RetryOptions: { DurationInSeconds: settings.partitioningRetrySeconds },
      }),
    },
    ProcessingConfiguration: changeProcessing(
      processors,
      toRecordFormatProcessors(current),
      toRecordFormatProcessors(settings),
    ),
  });
  return changedMembers(membersOf(current), membersOf(value));
}

function toHttpUpdate(
  current: HttpDestinationDto,
  value: HttpDestinationInput,
): HttpEndpointDestinationUpdate {
  if (value.accessKey && current.secretArn) {
    throw badRequest(
      'The endpoint takes its access key from a secret in AWS Secrets Manager. Change it there.',
    );
  }
  const membersOf = (
    settings: HttpDestinationDto,
    accessKey?: string,
  ): HttpEndpointDestinationUpdate => ({
    EndpointConfiguration: toEndpoint(settings, accessKey),
    RequestConfiguration: toRequestConfiguration(settings),
    BufferingHints: toBufferingHints(settings),
    RetryOptions: { DurationInSeconds: settings.retrySeconds },
  });
  return changedMembers(membersOf(current), membersOf(value, value.accessKey));
}

export function saveDestination(
  context: FirehoseContext,
  name: string,
  change: SectionChange<S3DestinationDto | HttpDestinationInput>,
): Promise<void> {
  const { value } = change;
  return saveSection<DestinationDto>(context, name, change, {
    label: 'destination settings',
    read: ({ destination }) => destination,
    apply: (destination) => ({ destination }),
    toUpdate: ({ destination: current }, processors) => {
      if (current.type === 'S3' && value.type === 'S3') {
        return { type: 'S3', update: toS3Update(current, value, processors) };
      }
      if (current.type === 'HttpEndpoint' && value.type === 'HttpEndpoint') {
        return { type: 'HttpEndpoint', update: toHttpUpdate(current, value) };
      }
      throw badRequest("The type of a stream's destination can't be changed.");
    },
  });
}

/** The backup of a stream with an HTTP endpoint is under other names than that of one with S3. */
function toBackupUpdate(
  { destination, backup: current, roleArn }: FirehoseStreamDto,
  { mode, settings }: BackupDto,
): DestinationUpdate {
  const stored = current?.settings ?? null;
  const delivery = settings && {
    ...(stored
      ? changedMembers(toS3Delivery(stored), toS3Delivery(settings))
      : { ...toS3Delivery(settings), RoleARN: roleArn ?? undefined }),
  };
  const hasNewDelivery = delivery !== null && Object.keys(delivery).length > 0;
  if (destination.type === 'HttpEndpoint') {
    const httpMode = mode === 'AllData' ? 'AllData' : 'FailedDataOnly';
    return {
      type: 'HttpEndpoint',
      update: {
        ...(httpMode !== current?.mode && { S3BackupMode: httpMode }),
        ...(hasNewDelivery && { S3Update: delivery }),
      },
    };
  }
  if (destination.type !== 'S3') return toSharedUpdate(destination, {});
  const s3Mode = mode === 'Disabled' ? 'Disabled' : 'Enabled';
  return {
    type: 'S3',
    update: {
      ...(s3Mode !== current?.mode && { S3BackupMode: s3Mode }),
      ...(hasNewDelivery && { S3BackupUpdate: delivery }),
    },
  };
}

export function saveBackup(
  context: FirehoseContext,
  name: string,
  change: SectionChange<BackupDto>,
): Promise<void> {
  return saveSection<BackupDto | null>(context, name, change, {
    label: 'backup settings',
    read: ({ backup }) => backup,
    apply: (backup) => ({ backup }),
    toUpdate: (stream) => toBackupUpdate(stream, change.value),
  });
}

export function saveErrorLogging(
  context: FirehoseContext,
  name: string,
  change: SectionChange<boolean>,
): Promise<void> {
  return saveSection(context, name, change, {
    label: 'error logging',
    read: ({ errorLogging }) => errorLogging?.isEnabled ?? false,
    apply: () => ({}),
    toUpdate: ({ destination, errorLogging }) => {
      const isEnabled = change.value;
      if (isEnabled === errorLogging?.isEnabled) return toSharedUpdate(destination, {});
      const names = errorLogging?.logGroupName ? errorLogging : defaultLogging(name);
      return toSharedUpdate(destination, {
        CloudWatchLoggingOptions: toLoggingOptions({ ...names, isEnabled }),
      });
    },
  });
}

/** One role for everything, as in the console. Firehose can't change the role of the source. */
export function saveServiceRole(
  context: FirehoseContext,
  name: string,
  change: SectionChange<string>,
): Promise<void> {
  const roleArn = change.value;
  return saveSection<string | null>(context, name, change, {
    label: 'service role',
    read: (stream) => stream.roleArn,
    apply: () => ({ roleArn }),
    toUpdate: ({ destination, backup, roleArn: current }, processors) => {
      if (roleArn === current) return toSharedUpdate(destination, {});
      const processing = withFunctionRole(processors, roleArn);
      const shared: SharedUpdate = {
        RoleARN: roleArn,
        ...(processing && { ProcessingConfiguration: processing }),
      };
      if (!backup?.settings) return toSharedUpdate(destination, shared);
      return destination.type === 'HttpEndpoint'
        ? { type: 'HttpEndpoint', update: { ...shared, S3Update: { RoleARN: roleArn } } }
        : { type: 'S3', update: { ...shared, S3BackupUpdate: { RoleARN: roleArn } } };
    },
  });
}

const ENCRYPTED_STATES = new Set(['ENABLED', 'ENABLING']);

export function readEncryptionInput({ encryption }: FirehoseStreamDto): EncryptionInput {
  const isEnabled = ENCRYPTED_STATES.has(encryption.status);
  return { isEnabled, keyArn: isEnabled ? encryption.keyArn : null };
}

export async function saveEncryption(
  context: FirehoseContext,
  name: string,
  { value, loaded }: SectionChange<EncryptionInput>,
): Promise<void> {
  const stream = toFirehoseStream(await describeStream(context, name));
  const current = readEncryptionInput(stream);
  assertLoadedState(`The server-side encryption of ${name}`, loaded, current);
  if (!value.isEnabled) {
    if (!current.isEnabled) return;
    await context
      .firehose()
      .send(new StopDeliveryStreamEncryptionCommand({ DeliveryStreamName: name }));
    return;
  }
  if (isDeepStrictEqual(value, current)) return;
  await context.firehose().send(
    new StartDeliveryStreamEncryptionCommand({
      DeliveryStreamName: name,
      DeliveryStreamEncryptionConfigurationInput: toEncryptionInput(value.keyArn),
    }),
  );
}

export async function saveStreamTags(
  context: FirehoseContext,
  name: string,
  change: TagsChange,
): Promise<void> {
  await saveTags(await readStreamTags(context, name), change, {
    remove: (keys) =>
      context
        .firehose()
        .send(new UntagDeliveryStreamCommand({ DeliveryStreamName: name, TagKeys: keys })),
    set: (tags) =>
      context
        .firehose()
        .send(new TagDeliveryStreamCommand({ DeliveryStreamName: name, Tags: toTagList(tags) })),
  });
}
