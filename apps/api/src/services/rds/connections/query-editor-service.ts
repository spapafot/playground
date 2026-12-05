import { DescribeDBClustersCommand } from '@aws-sdk/client-rds';
import {
  type ArrayValue,
  type ColumnMetadata,
  ExecuteStatementCommand,
  type Field,
} from '@aws-sdk/client-rds-data';
import type { RdsContext } from '../rds-context.js';
import { createCredentialsSecret, type SecretDto } from './secrets-service.js';

/** One cell of a result set as JSON can carry it; binary values arrive as base64. */
export type CellValue = string | number | boolean | null;

export interface ResultColumnDto {
  name: string;
  typeName: string | null;
}

/** What one statement answered. `records` is null for statements without a result set. */
export interface StatementResultDto {
  columns: ResultColumnDto[];
  records: CellValue[][] | null;
  numberOfRecordsUpdated: number;
  durationMs: number;
}

export interface RunStatementInput {
  clusterArn: string;
  secretArn: string;
  database?: string;
  sql: string;
}

function arrayToCell(value: ArrayValue | null): CellValue {
  if (value === null) return null;
  const items =
    value.booleanValues ??
    value.longValues ??
    value.doubleValues ??
    value.stringValues ??
    value.arrayValues?.map(arrayToCell) ??
    [];
  return JSON.stringify(items);
}

export function toCellValue(field: Field): CellValue {
  if (field.isNull) return null;
  if (field.booleanValue !== undefined) return field.booleanValue;
  if (field.longValue !== undefined) return field.longValue;
  if (field.doubleValue !== undefined) return field.doubleValue;
  if (field.stringValue !== undefined) return field.stringValue;
  if (field.blobValue !== undefined) return Buffer.from(field.blobValue).toString('base64');
  if (field.arrayValue !== undefined) return arrayToCell(field.arrayValue);
  return null;
}

function toResultColumn(column: ColumnMetadata, index: number): ResultColumnDto {
  return {
    name: column.label || column.name || `column${index + 1}`,
    typeName: column.typeName ?? null,
  };
}

/**
 * Runs one SQL statement through the Data API. The emulator refuses more than one statement
 * per call ("Multistatements aren't supported."), so the query editor sends them one by one.
 */
export async function runStatement(
  context: RdsContext,
  input: RunStatementInput,
): Promise<StatementResultDto> {
  const startedAt = performance.now();
  const response = await context.rdsData().send(
    new ExecuteStatementCommand({
      resourceArn: input.clusterArn,
      secretArn: input.secretArn,
      database: input.database || undefined,
      sql: input.sql,
      includeResultMetadata: true,
    }),
  );
  const durationMs = Math.round(performance.now() - startedAt);
  return {
    columns: (response.columnMetadata ?? []).map(toResultColumn),
    records: response.records ? response.records.map((row) => row.map(toCellValue)) : null,
    numberOfRecordsUpdated: response.numberOfRecordsUpdated ?? 0,
    durationMs,
  };
}

export interface CreateCredentialsInput {
  clusterId: string;
  username: string;
  password: string;
}

/**
 * Stores new database credentials as the console's query editor does: a secret named
 * rds-db-credentials/<cluster resource id>/<username>/<timestamp>, which the "Database
 * username" list offers again for that cluster.
 */
export async function createQueryEditorCredentials(
  context: RdsContext,
  input: CreateCredentialsInput,
): Promise<SecretDto> {
  const result = await context
    .rds()
    .send(new DescribeDBClustersCommand({ DBClusterIdentifier: input.clusterId }));
  const cluster = result.DBClusters?.[0];
  const resourceId = cluster?.DbClusterResourceId ?? input.clusterId;
  return createCredentialsSecret(context, {
    name: `rds-db-credentials/${resourceId}/${input.username}/${Date.now()}`,
    description: `Query editor credentials for ${input.clusterId}`,
    value: {
      dbClusterIdentifier: input.clusterId,
      engine: cluster?.Engine ?? '',
      username: input.username,
      password: input.password,
    },
  });
}
