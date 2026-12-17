import {
  DeleteBucketInventoryConfigurationCommand,
  type InventoryConfiguration as SdkInventoryConfiguration,
  type InventoryOptionalField,
  ListBucketInventoryConfigurationsCommand,
  PutBucketInventoryConfigurationCommand,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import { configurationNameSchema, fromBucketArn, toBucketArn } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';

const OPTIONAL_FIELDS = [
  'Size',
  'LastModifiedDate',
  'StorageClass',
  'ETag',
  'IsMultipartUploaded',
  'ReplicationStatus',
  'EncryptionStatus',
  'ObjectLockRetainUntilDate',
  'ObjectLockMode',
  'ObjectLockLegalHoldStatus',
  'IntelligentTieringAccessTier',
  'BucketKeyStatus',
  'ChecksumAlgorithm',
  'ObjectAccessControlList',
  'ObjectOwner',
] as const satisfies readonly InventoryOptionalField[];

export const inventoryConfigurationSchema = z.object({
  name: configurationNameSchema,
  enabled: z.boolean(),
  prefix: z.string(),
  includesAllVersions: z.boolean(),
  destinationBucket: z.string().min(1),
  destinationPrefix: z.string(),
  frequency: z.enum(['Daily', 'Weekly']),
  format: z.enum(['CSV', 'ORC', 'Parquet']),
  encryption: z
    .discriminatedUnion('type', [
      z.object({ type: z.literal('SSE-S3') }),
      z.object({ type: z.literal('SSE-KMS'), kmsKeyArn: z.string().min(1) }),
    ])
    .nullable(),
  optionalFields: z.array(z.enum(OPTIONAL_FIELDS)),
});

export type InventoryConfigurationInput = z.infer<typeof inventoryConfigurationSchema>;

export interface InventoryConfiguration extends Omit<
  InventoryConfigurationInput,
  'frequency' | 'format' | 'optionalFields'
> {
  frequency: string;
  format: string;
  optionalFields: string[];
}

function toInventoryConfiguration(configuration: SdkInventoryConfiguration) {
  const destination = configuration.Destination?.S3BucketDestination;
  const kmsKeyArn = destination?.Encryption?.SSEKMS?.KeyId;
  let encryption: InventoryConfiguration['encryption'] = null;
  if (kmsKeyArn) encryption = { type: 'SSE-KMS', kmsKeyArn };
  else if (destination?.Encryption?.SSES3) encryption = { type: 'SSE-S3' };
  return {
    name: configuration.Id ?? '',
    enabled: configuration.IsEnabled ?? false,
    prefix: configuration.Filter?.Prefix ?? '',
    includesAllVersions: configuration.IncludedObjectVersions === 'All',
    destinationBucket: fromBucketArn(destination?.Bucket),
    destinationPrefix: destination?.Prefix ?? '',
    frequency: configuration.Schedule?.Frequency ?? '',
    format: destination?.Format ?? '',
    encryption,
    optionalFields: configuration.OptionalFields ?? [],
  } satisfies InventoryConfiguration;
}

function toSdkEncryption(encryption: InventoryConfigurationInput['encryption']) {
  if (encryption === null) return undefined;
  return encryption.type === 'SSE-S3' ? { SSES3: {} } : { SSEKMS: { KeyId: encryption.kmsKeyArn } };
}

export async function listInventoryConfigurations(
  context: S3Context,
  bucket: string,
): Promise<InventoryConfiguration[]> {
  const configurations: InventoryConfiguration[] = [];
  let continuationToken: string | undefined;
  do {
    const page = await context.s3().send(
      new ListBucketInventoryConfigurationsCommand({
        Bucket: bucket,
        ContinuationToken: continuationToken,
      }),
    );
    configurations.push(...(page.InventoryConfigurationList ?? []).map(toInventoryConfiguration));
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);
  return configurations;
}

export async function putInventoryConfiguration(
  context: S3Context,
  bucket: string,
  input: InventoryConfigurationInput,
): Promise<void> {
  await context.s3().send(
    new PutBucketInventoryConfigurationCommand({
      Bucket: bucket,
      Id: input.name,
      InventoryConfiguration: {
        Id: input.name,
        IsEnabled: input.enabled,
        Filter: input.prefix ? { Prefix: input.prefix } : undefined,
        IncludedObjectVersions: input.includesAllVersions ? 'All' : 'Current',
        Schedule: { Frequency: input.frequency },
        OptionalFields: input.optionalFields.length > 0 ? input.optionalFields : undefined,
        Destination: {
          S3BucketDestination: {
            AccountId: await context.getAccountId(),
            Bucket: toBucketArn(input.destinationBucket),
            Prefix: input.destinationPrefix || undefined,
            Format: input.format,
            Encryption: toSdkEncryption(input.encryption),
          },
        },
      },
    }),
  );
}

export async function deleteInventoryConfiguration(
  context: S3Context,
  bucket: string,
  name: string,
): Promise<void> {
  await context
    .s3()
    .send(new DeleteBucketInventoryConfigurationCommand({ Bucket: bucket, Id: name }));
}
