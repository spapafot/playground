import {
  DescribeExportCommand,
  type ExportDescription,
  type ExportViewType,
  ExportTableToPointInTimeCommand,
  ListExportsCommand,
} from '@aws-sdk/client-dynamodb';
import { describeTable } from '../dynamodb-common.js';
import type { DynamodbContext } from '../dynamodb-context.js';

export type ExportFormat = 'DYNAMODB_JSON' | 'ION';

export interface TableExport {
  arn: string;
  /** IN_PROGRESS, COMPLETED or FAILED. */
  status: string;
  tableName: string;
  tableArn: string | null;
  s3Bucket: string | null;
  s3Prefix: string | null;
  format: string | null;
  type: string | null;
  exportTime: string | null;
  startTime: string | null;
  endTime: string | null;
  itemCount: number | null;
  billedSizeBytes: number | null;
  manifest: string | null;
  sseAlgorithm: string | null;
  kmsKeyId: string | null;
  failureMessage: string | null;
  incremental: { fromTime: string | null; toTime: string | null; viewType: string | null } | null;
}

export interface ExportInput {
  tableName: string;
  s3Bucket: string;
  s3Prefix?: string;
  s3BucketOwner?: string;
  format: ExportFormat;
  /** A full export of the table at exportTime (or now), or the changes between two times. */
  type: 'FULL_EXPORT' | 'INCREMENTAL_EXPORT';
  exportTime?: string;
  incremental?: { fromTime: string; toTime: string; viewType: ExportViewType };
  sseAlgorithm: 'AES256' | 'KMS';
  kmsKeyId?: string;
}

function iso(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

/** The table name is the ARN's last segment; DescribeExport does not repeat it. */
function tableNameOf(tableArn: string | undefined): string {
  return tableArn?.slice(tableArn.lastIndexOf('/') + 1) ?? '';
}

export function toTableExport(description: ExportDescription): TableExport {
  const incremental = description.IncrementalExportSpecification;
  return {
    arn: description.ExportArn ?? '',
    status: description.ExportStatus ?? 'IN_PROGRESS',
    tableName: tableNameOf(description.TableArn),
    tableArn: description.TableArn ?? null,
    s3Bucket: description.S3Bucket ?? null,
    s3Prefix: description.S3Prefix ?? null,
    format: description.ExportFormat ?? null,
    type: description.ExportType ?? null,
    exportTime: iso(description.ExportTime),
    startTime: iso(description.StartTime),
    endTime: iso(description.EndTime),
    itemCount: description.ItemCount ?? null,
    billedSizeBytes: description.BilledSizeBytes ?? null,
    manifest: description.ExportManifest ?? null,
    sseAlgorithm: description.S3SseAlgorithm ?? null,
    kmsKeyId: description.S3SseKmsKeyId ?? null,
    failureMessage: description.FailureMessage ?? null,
    incremental:
      description.ExportType === 'INCREMENTAL_EXPORT'
        ? {
            fromTime: iso(incremental?.ExportFromTime),
            toTime: iso(incremental?.ExportToTime),
            viewType: incremental?.ExportViewType ?? null,
          }
        : null,
  };
}

export function createExportsService(context: DynamodbContext) {
  const client = () => context.dynamodb();

  async function getExport(exportArn: string): Promise<TableExport> {
    const response = await client().send(new DescribeExportCommand({ ExportArn: exportArn }));
    if (!response.ExportDescription) throw new Error(`No description for ${exportArn}.`);
    return toTableExport(response.ExportDescription);
  }

  /** ListExports names only the ARN and status, so each export is described for the list. */
  async function listExports(): Promise<TableExport[]> {
    const arns: string[] = [];
    let nextToken: string | undefined;
    do {
      const page = await client().send(new ListExportsCommand({ NextToken: nextToken }));
      arns.push(...(page.ExportSummaries ?? []).map((summary) => summary.ExportArn ?? ''));
      nextToken = page.NextToken;
    } while (nextToken);
    const exports = await Promise.all(arns.filter(Boolean).map(getExport));
    return exports.sort((first, second) =>
      (second.startTime ?? '').localeCompare(first.startTime ?? ''),
    );
  }

  async function exportTable(input: ExportInput): Promise<TableExport> {
    const { TableArn: tableArn } = await describeTable(context, input.tableName);
    const incremental = input.type === 'INCREMENTAL_EXPORT' ? input.incremental : undefined;
    const response = await client().send(
      new ExportTableToPointInTimeCommand({
        TableArn: tableArn,
        S3Bucket: input.s3Bucket,
        S3Prefix: input.s3Prefix,
        S3BucketOwner: input.s3BucketOwner,
        ExportFormat: input.format,
        ExportType: input.type,
        ExportTime: !incremental && input.exportTime ? new Date(input.exportTime) : undefined,
        IncrementalExportSpecification: incremental
          ? {
              ExportFromTime: new Date(incremental.fromTime),
              ExportToTime: new Date(incremental.toTime),
              ExportViewType: incremental.viewType,
            }
          : undefined,
        S3SseAlgorithm: input.sseAlgorithm,
        S3SseKmsKeyId: input.sseAlgorithm === 'KMS' ? input.kmsKeyId : undefined,
      }),
    );
    if (!response.ExportDescription) throw new Error('DynamoDB returned no export description.');
    return toTableExport(response.ExportDescription);
  }

  return { listExports, getExport, exportTable };
}

export type ExportsService = ReturnType<typeof createExportsService>;
