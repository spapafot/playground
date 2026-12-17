import { getConfigurationNameError } from '../../s3-configuration-names';
import { buildS3Uri } from '../../s3-format';
import { parseS3Uri } from '../../s3-uri';
import type {
  InventoryConfiguration,
  InventoryFormat,
  InventoryFrequency,
} from '../management-types';

export type InventoryEncryption = 'none' | 'SSE-S3' | 'SSE-KMS';

export interface InventoryDraft {
  name: string;
  enabled: boolean;
  prefix: string;
  includesAllVersions: boolean;
  /** An S3 URI; its prefix is the folder of the reports. */
  destination: string;
  frequency: InventoryFrequency;
  format: InventoryFormat;
  encryption: InventoryEncryption;
  kmsKeyArn: string;
  optionalFields: string[];
}

/** The "Additional metadata fields", in the console's groups. */
export const OPTIONAL_FIELD_GROUPS = [
  {
    label: 'Object',
    fields: [
      { id: 'Size', label: 'Size' },
      { id: 'LastModifiedDate', label: 'Last modified' },
      { id: 'IsMultipartUploaded', label: 'Multipart upload' },
      { id: 'ReplicationStatus', label: 'Replication status' },
      { id: 'EncryptionStatus', label: 'Encryption' },
      { id: 'BucketKeyStatus', label: 'Bucket Key status' },
      { id: 'ObjectAccessControlList', label: 'Object access control list' },
      { id: 'ObjectOwner', label: 'Object owner' },
    ],
  },
  {
    label: 'Storage class',
    fields: [
      { id: 'StorageClass', label: 'Storage class' },
      { id: 'IntelligentTieringAccessTier', label: 'Intelligent-Tiering: Access tier' },
    ],
  },
  {
    label: 'Data integrity',
    fields: [
      { id: 'ETag', label: 'ETag' },
      { id: 'ChecksumAlgorithm', label: 'Checksum function' },
    ],
  },
  {
    label: 'Object Lock',
    fields: [
      { id: 'ObjectLockMode', label: 'Retention mode' },
      { id: 'ObjectLockRetainUntilDate', label: 'Retain until date' },
      { id: 'ObjectLockLegalHoldStatus', label: 'Legal hold status' },
    ],
  },
];

export function toInventoryDraft(
  configuration: InventoryConfiguration | undefined,
): InventoryDraft {
  if (!configuration) {
    return {
      name: '',
      enabled: true,
      prefix: '',
      includesAllVersions: false,
      destination: '',
      frequency: 'Daily',
      format: 'CSV',
      encryption: 'none',
      kmsKeyArn: '',
      optionalFields: [],
    };
  }
  const { destinationBucket, destinationPrefix, encryption, ...settings } = configuration;
  return {
    ...settings,
    destination: buildS3Uri(destinationBucket, destinationPrefix),
    encryption: encryption?.type ?? 'none',
    kmsKeyArn: encryption?.type === 'SSE-KMS' ? encryption.kmsKeyArn : '',
  };
}

export interface InventoryErrors {
  name?: string;
  destination?: string;
  kmsKeyArn?: string;
}

export function getInventoryErrors(draft: InventoryDraft, takenNames: string[]): InventoryErrors {
  return {
    name: getConfigurationNameError(draft.name.trim(), takenNames),
    destination: parseS3Uri(draft.destination)
      ? undefined
      : 'Enter a destination such as s3://my-reports/inventory.',
    kmsKeyArn:
      draft.encryption === 'SSE-KMS' && !draft.kmsKeyArn.trim()
        ? 'Choose an AWS KMS key.'
        : undefined,
  };
}

function toEncryption({ encryption, kmsKeyArn }: InventoryDraft) {
  if (encryption === 'none') return null;
  return encryption === 'SSE-S3'
    ? { type: encryption }
    : { type: encryption, kmsKeyArn: kmsKeyArn.trim() };
}

export function toInventoryConfiguration(draft: InventoryDraft): InventoryConfiguration {
  const destination = parseS3Uri(draft.destination);
  return {
    name: draft.name.trim(),
    enabled: draft.enabled,
    prefix: draft.prefix,
    includesAllVersions: draft.includesAllVersions,
    destinationBucket: destination?.bucket ?? '',
    // S3 puts its own slash between the prefix and the bucket name
    destinationPrefix: destination?.prefix.replace(/\/$/, '') ?? '',
    frequency: draft.frequency,
    format: draft.format,
    encryption: toEncryption(draft),
    optionalFields: draft.optionalFields,
  };
}
