import {
  CreateBucketMetadataConfigurationCommand,
  DeleteBucketMetadataConfigurationCommand,
  GetBucketMetadataConfigurationCommand,
  type RecordExpiration,
  UpdateBucketMetadataInventoryTableConfigurationCommand,
  UpdateBucketMetadataJournalTableConfigurationCommand,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import type { S3Context } from '../s3-context.js';

const MIN_EXPIRATION_DAYS = 7;
const MAX_EXPIRATION_DAYS = 2_147_483_647;

const tableEncryptionSchema = z
  .discriminatedUnion('type', [
    z.object({ type: z.literal('AES256') }),
    z.object({ type: z.literal('aws:kms'), kmsKeyArn: z.string().min(1) }),
  ])
  .nullable();

type TableEncryption = z.infer<typeof tableEncryptionSchema>;

export const journalTableSchema = z.object({
  /** Days the records of the journal table are kept; null keeps them forever. */
  recordExpirationDays: z
    .number()
    .int()
    .min(MIN_EXPIRATION_DAYS)
    .max(MAX_EXPIRATION_DAYS)
    .nullable(),
});

/** Encryption is fixed once a table exists; null uses the encryption of the table bucket. */
export const inventoryTableSchema = z.object({
  enabled: z.boolean(),
  encryption: tableEncryptionSchema.default(null),
});

export const createMetadataTablesSchema = z.object({
  journalTable: journalTableSchema.extend({ encryption: tableEncryptionSchema.default(null) }),
  inventoryTable: inventoryTableSchema,
});

export interface MetadataTable {
  name: string;
  arn: string | null;
  /** CREATING, BACKFILLING, ACTIVE or FAILED. */
  status: string;
  errorMessage: string | null;
}

export interface MetadataConfiguration {
  tableBucketArn: string;
  namespace: string;
  journalTable: MetadataTable & { recordExpirationDays: number | null };
  /** Null while the live inventory table is disabled. */
  inventoryTable: MetadataTable | null;
}

interface SdkTable {
  TableName?: string | undefined;
  TableArn?: string | undefined;
  TableStatus?: string | undefined;
  Error?: { ErrorMessage?: string | undefined } | undefined;
}

function toMetadataTable(table: SdkTable | undefined): MetadataTable {
  return {
    name: table?.TableName ?? '',
    arn: table?.TableArn ?? null,
    status: table?.TableStatus ?? '',
    errorMessage: table?.Error?.ErrorMessage ?? null,
  };
}

function toRecordExpiration(days: number | null): RecordExpiration {
  return days === null ? { Expiration: 'DISABLED' } : { Expiration: 'ENABLED', Days: days };
}

function toSdkEncryption(encryption: TableEncryption) {
  if (encryption === null) return undefined;
  return encryption.type === 'AES256'
    ? { SseAlgorithm: encryption.type }
    : { SseAlgorithm: encryption.type, KmsKeyArn: encryption.kmsKeyArn };
}

function toSdkInventoryTable(input: z.infer<typeof inventoryTableSchema>) {
  return {
    ConfigurationState: input.enabled ? ('ENABLED' as const) : ('DISABLED' as const),
    EncryptionConfiguration: input.enabled ? toSdkEncryption(input.encryption) : undefined,
  };
}

export async function getMetadataConfiguration(
  context: S3Context,
  bucket: string,
): Promise<MetadataConfiguration | null> {
  const response = await context
    .s3()
    .send(new GetBucketMetadataConfigurationCommand({ Bucket: bucket }));
  const configuration = response.GetBucketMetadataConfigurationResult?.MetadataConfigurationResult;
  if (!configuration) return null;
  const journal = configuration.JournalTableConfigurationResult;
  const inventory = configuration.InventoryTableConfigurationResult;
  return {
    tableBucketArn: configuration.DestinationResult?.TableBucketArn ?? '',
    namespace: configuration.DestinationResult?.TableNamespace ?? '',
    journalTable: {
      ...toMetadataTable(journal),
      recordExpirationDays: journal?.RecordExpiration?.Days ?? null,
    },
    inventoryTable: inventory?.ConfigurationState === 'ENABLED' ? toMetadataTable(inventory) : null,
  };
}

export async function createMetadataConfiguration(
  context: S3Context,
  bucket: string,
  { journalTable, inventoryTable }: z.infer<typeof createMetadataTablesSchema>,
): Promise<void> {
  await context.s3().send(
    new CreateBucketMetadataConfigurationCommand({
      Bucket: bucket,
      MetadataConfiguration: {
        JournalTableConfiguration: {
          RecordExpiration: toRecordExpiration(journalTable.recordExpirationDays),
          EncryptionConfiguration: toSdkEncryption(journalTable.encryption),
        },
        InventoryTableConfiguration: toSdkInventoryTable(inventoryTable),
      },
    }),
  );
}

export async function setJournalRecordExpiration(
  context: S3Context,
  bucket: string,
  recordExpirationDays: number | null,
): Promise<void> {
  await context.s3().send(
    new UpdateBucketMetadataJournalTableConfigurationCommand({
      Bucket: bucket,
      JournalTableConfiguration: { RecordExpiration: toRecordExpiration(recordExpirationDays) },
    }),
  );
}

export async function setInventoryTable(
  context: S3Context,
  bucket: string,
  input: z.infer<typeof inventoryTableSchema>,
): Promise<void> {
  await context.s3().send(
    new UpdateBucketMetadataInventoryTableConfigurationCommand({
      Bucket: bucket,
      InventoryTableConfiguration: toSdkInventoryTable(input),
    }),
  );
}

export async function deleteMetadataConfiguration(
  context: S3Context,
  bucket: string,
): Promise<void> {
  await context.s3().send(new DeleteBucketMetadataConfigurationCommand({ Bucket: bucket }));
}
