import type {
  JobManifest,
  JobManifestGenerator,
  JobOperation,
  JobReport,
  KeyNameConstraint,
} from '@aws-sdk/client-s3-control';
import { bucketArn, objectArn } from '../shared/s3-arns.js';
import { toS3Tags } from '../shared/s3-area-common.js';
import type {
  BatchManifestInput,
  BatchOperationInput,
  CreateBatchJobInput,
} from './batch-jobs-types.js';

type CsvManifestInput = Extract<BatchManifestInput, { source: 'csv' }>;
type GeneratedManifestInput = Extract<BatchManifestInput, { source: 'generated' }>;

export function toJobOperation(operation: BatchOperationInput): JobOperation {
  switch (operation.type) {
    case 'copy':
      return {
        S3PutObjectCopy: {
          TargetResource: bucketArn(operation.bucket),
          TargetKeyPrefix: operation.prefix,
          StorageClass: operation.storageClass,
        },
      };
    case 'invokeLambda':
      return { LambdaInvoke: { FunctionArn: operation.functionArn } };
    case 'replaceTags':
      return { S3PutObjectTagging: { TagSet: toS3Tags(operation.tags) } };
    case 'deleteTags':
      return { S3DeleteObjectTagging: {} };
  }
}

export function toCsvManifest(manifest: CsvManifestInput, etag: string): JobManifest {
  return {
    Spec: {
      Format: 'S3BatchOperations_CSV_20180820',
      Fields: manifest.hasVersionIds ? ['Bucket', 'Key', 'VersionId'] : ['Bucket', 'Key'],
    },
    Location: { ObjectArn: objectArn(manifest.bucket, manifest.key), ETag: etag },
  };
}

function toKeyNameConstraint(manifest: GeneratedManifestInput): KeyNameConstraint | undefined {
  const { prefix, suffix, substring } = manifest;
  if (!prefix && !suffix && !substring) return undefined;
  return {
    MatchAnyPrefix: prefix ? [prefix] : undefined,
    MatchAnySuffix: suffix ? [suffix] : undefined,
    MatchAnySubstring: substring ? [substring] : undefined,
  };
}

export function toManifestGenerator(manifest: GeneratedManifestInput): JobManifestGenerator {
  return {
    S3JobManifestGenerator: {
      SourceBucket: bucketArn(manifest.bucket),
      Filter: {
        KeyNameConstraint: toKeyNameConstraint(manifest),
        CreatedAfter: manifest.createdAfter ? new Date(manifest.createdAfter) : undefined,
        CreatedBefore: manifest.createdBefore ? new Date(manifest.createdBefore) : undefined,
      },
      EnableManifestOutput: manifest.outputBucket !== undefined,
      ManifestOutputLocation: manifest.outputBucket
        ? {
            Bucket: bucketArn(manifest.outputBucket),
            ManifestFormat: 'S3InventoryReport_CSV_20211130',
          }
        : undefined,
    },
  };
}

export function toJobReport(report: CreateBatchJobInput['report']): JobReport {
  if (!report) return { Enabled: false };
  return {
    Enabled: true,
    Bucket: bucketArn(report.bucket),
    Prefix: report.prefix,
    Format: 'Report_CSV_20180820',
    ReportScope: report.scope,
  };
}
