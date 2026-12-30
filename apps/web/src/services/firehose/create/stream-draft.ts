import type { ServiceRoleChoice } from '../../../components/service-role';
import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../config';
import { type TagDraft, toTagMap } from '../../../utils/tags';
import { type BackupValues, newBackup, toBackup } from '../fields/backup-values';
import {
  type HttpDestinationValues,
  NEW_HTTP_DESTINATION,
  NEW_S3_DESTINATION,
  type S3DestinationValues,
  toDestination,
} from '../fields/destination-values';
import { type EncryptionValues, NEW_ENCRYPTION, toEncryption } from '../fields/encryption-values';
import {
  NEW_TRANSFORMATION,
  toTransformation,
  type TransformationValues,
} from '../fields/transformation-values';
import type { CreateFirehoseStreamInput } from '../firehose-types';

export type SourceType = 'DirectPut' | 'Kinesis';
export type DestinationType = 'S3' | 'HttpEndpoint';

export interface StreamDraft {
  source: SourceType | null;
  sourceStreamArn: string;
  destination: DestinationType | null;
  /** Null until the user types one: the proposed name follows the source and the destination. */
  typedName: string | null;
  /** Five letters that make the proposed name a new one. */
  nameSuffix: string;
  transformation: TransformationValues;
  s3: S3DestinationValues;
  http: HttpDestinationValues;
  /** Of a delivery to Amazon S3. */
  s3Backup: BackupValues;
  httpBackup: BackupValues;
  encryption: EncryptionValues;
  hasErrorLogging: boolean;
  /** Null for the proposed new role, whose name follows that of the stream. */
  role: ServiceRoleChoice | null;
  /** The number at the end of the proposed role name. */
  roleNumber: number;
  tags: TagDraft[];
}

const NAME_PARTS: Readonly<Record<SourceType | DestinationType, string>> = {
  DirectPut: 'PUT',
  Kinesis: 'KDS',
  S3: 'S3',
  HttpEndpoint: 'HTP',
};
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const SUFFIX_LENGTH = 5;
/** With this much of the name, the role name has the 64 characters that IAM takes at most. */
const NAME_PART_OF_ROLE = 13;
const MAX_NAME_LENGTH = 64;
const NAME_PATTERN = /^[a-zA-Z0-9_.-]+$/;
const STREAM_ARN_PATTERN = /^arn:[^:]+:kinesis:[^:]+:\d{12}:stream\/.+$/;

function randomLetters(): string {
  return Array.from(
    { length: SUFFIX_LENGTH },
    () => LETTERS[Math.floor(Math.random() * LETTERS.length)],
  ).join('');
}

/** `sourceStream` is the name of a Kinesis data stream, when the page was opened from there. */
export function newStreamDraft(sourceStream: string | null): StreamDraft {
  return {
    source: sourceStream ? 'Kinesis' : null,
    sourceStreamArn: sourceStream
      ? `arn:aws:kinesis:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:stream/${sourceStream}`
      : '',
    destination: null,
    typedName: null,
    nameSuffix: randomLetters(),
    transformation: NEW_TRANSFORMATION,
    s3: NEW_S3_DESTINATION,
    http: NEW_HTTP_DESTINATION,
    s3Backup: newBackup('Disabled'),
    httpBackup: newBackup('FailedDataOnly'),
    encryption: NEW_ENCRYPTION,
    hasErrorLogging: true,
    role: null,
    roleNumber: Date.now(),
    tags: [],
  };
}

/** Once the source and the destination are chosen, the rest of the form appears. */
export type ReadyDraft = StreamDraft & { source: SourceType; destination: DestinationType };

export function isReady(draft: StreamDraft): draft is ReadyDraft {
  return draft.source !== null && draft.destination !== null;
}

export function nameOf({ typedName, source, destination, nameSuffix }: ReadyDraft): string {
  return typedName ?? `${NAME_PARTS[source]}-${NAME_PARTS[destination]}-${nameSuffix}`;
}

/** For example "KinesisFirehoseServiceRole-orders-us-east-1-1764577800000". */
export function suggestStreamRoleName(streamName: string, roleNumber: number): string {
  const namePart = streamName.slice(0, NAME_PART_OF_ROLE);
  return `KinesisFirehoseServiceRole-${namePart}-${DEFAULT_REGION}-${roleNumber}`;
}

export function proposedRoleName(draft: ReadyDraft): string {
  return suggestStreamRoleName(nameOf(draft), draft.roleNumber);
}

export function roleOf(draft: ReadyDraft): ServiceRoleChoice {
  return draft.role ?? { mode: 'new', roleName: proposedRoleName(draft) };
}

export function backupOf(draft: ReadyDraft): BackupValues {
  return draft.destination === 'S3' ? draft.s3Backup : draft.httpBackup;
}

/** The emulator doesn't decompress for an HTTP endpoint, so the form has no such field there. */
function transformationOf({ transformation, destination }: ReadyDraft): TransformationValues {
  return destination === 'S3' ? transformation : { ...transformation, decompressesLogs: false };
}

export function findNameError(name: string): string | undefined {
  if (!name) return 'Enter a name for the Firehose stream.';
  if (name.length > MAX_NAME_LENGTH)
    return `The name can have up to ${MAX_NAME_LENGTH} characters.`;
  return NAME_PATTERN.test(name)
    ? undefined
    : 'Use only letters, numbers, underscores, hyphens and periods.';
}

export function findSourceStreamError({ source, sourceStreamArn }: StreamDraft) {
  if (source !== 'Kinesis' || STREAM_ARN_PATTERN.test(sourceStreamArn.trim())) return undefined;
  return 'Choose a data stream or enter its ARN.';
}

/** Call it only for a draft without an error. The role comes with the save. */
export function toCreateInput(draft: ReadyDraft): Omit<CreateFirehoseStreamInput, 'roleArn'> {
  const isDirectPut = draft.source === 'DirectPut';
  return {
    name: nameOf(draft),
    sourceStreamArn: isDirectPut ? null : draft.sourceStreamArn.trim(),
    destination: toDestination(draft.destination === 'S3' ? draft.s3 : draft.http),
    transformation: toTransformation(transformationOf(draft)),
    backup: toBackup(backupOf(draft)),
    hasErrorLogging: draft.hasErrorLogging,
    ...(isDirectPut && { encryption: toEncryption(draft.encryption) }),
    tags: toTagMap(draft.tags),
  };
}
