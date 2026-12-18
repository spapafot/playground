import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { bucketApiPath } from '../s3-api';
import { s3QueryKeys } from '../s3-queries';
import type { Section } from '../s3-types';

const POLL_INTERVAL_MS = 2000;
/** The table states that don't change on their own. */
const SETTLED_STATUSES = new Set(['ACTIVE', 'FAILED']);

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

/** Null uses the encryption of the table bucket. */
export type TableEncryption = { type: 'AES256' } | { type: 'aws:kms'; kmsKeyArn: string } | null;

export interface InventoryTableInput {
  enabled: boolean;
  encryption: TableEncryption;
}

export interface CreateMetadataTablesInput {
  journalTable: { recordExpirationDays: number | null; encryption: TableEncryption };
  inventoryTable: InventoryTableInput;
}

function configurationPath(bucketName: string): string {
  return `${bucketApiPath(bucketName)}/metadata-configuration`;
}

export const metadataTablesApi = {
  create: (bucketName: string, input: CreateMetadataTablesInput) =>
    request(configurationPath(bucketName), { method: 'POST', body: input }),
  putJournalTable: (bucketName: string, recordExpirationDays: number | null) =>
    request<void>(`${configurationPath(bucketName)}/journal-table`, {
      method: 'PUT',
      body: { recordExpirationDays },
    }),
  putInventoryTable: (bucketName: string, input: InventoryTableInput) =>
    request<void>(`${configurationPath(bucketName)}/inventory-table`, {
      method: 'PUT',
      body: input,
    }),
  delete: (bucketName: string) =>
    request<void>(configurationPath(bucketName), { method: 'DELETE' }),
};

function isSettled(configuration: MetadataConfiguration): boolean {
  const { journalTable, inventoryTable } = configuration;
  return [journalTable, inventoryTable].every(
    (table) => table === null || SETTLED_STATUSES.has(table.status),
  );
}

/** Polls while S3 is still creating the tables. */
export function useMetadataConfiguration(
  bucketName: string,
): UseQueryResult<Section<MetadataConfiguration | null>, ApiError> {
  return useQuery<Section<MetadataConfiguration | null>, ApiError>({
    queryKey: [...s3QueryKeys.bucket(bucketName), 'metadata-configuration'],
    queryFn: async () => {
      const response = await request<{
        metadataConfiguration: Section<MetadataConfiguration | null>;
      }>(configurationPath(bucketName));
      return response.metadataConfiguration;
    },
    refetchInterval: ({ state }) => {
      const section = state.data;
      const isMoving = section?.status === 'ok' && section.value && !isSettled(section.value);
      return isMoving ? POLL_INTERVAL_MS : false;
    },
  });
}
