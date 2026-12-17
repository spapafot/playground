import type {
  JobDescriptor,
  JobListDescriptor,
  JobManifestGeneratorFilter,
  JobOperation,
  JobProgressSummary,
} from '@aws-sdk/client-s3-control';
import { bucketNameFromArn } from '../shared/s3-arns.js';
import { toIso, type TagMap } from '../shared/s3-area-common.js';
import type {
  BatchJobDetail,
  BatchJobManifest,
  BatchJobSummary,
  OperationSetting,
} from './batch-jobs-types.js';

const AWAITING_CONFIRMATION = 'AwaitingConfirmation';

function toProgress(progress: JobProgressSummary | undefined) {
  return {
    totalTasks: progress?.TotalNumberOfTasks ?? 0,
    succeededTasks: progress?.NumberOfTasksSucceeded ?? 0,
    failedTasks: progress?.NumberOfTasksFailed ?? 0,
  };
}

/** ListJobs names the operation; DescribeJob holds it as the one key that is set. */
function operationName(operation: JobOperation | undefined): string {
  const entry = Object.entries(operation ?? {}).find(([, settings]) => settings !== undefined);
  return entry?.[0] ?? '';
}

export function toBatchJobSummary(job: JobListDescriptor): BatchJobSummary {
  return {
    id: job.JobId ?? '',
    description: job.Description ?? null,
    operation: job.Operation ?? '',
    status: job.Status ?? 'New',
    priority: job.Priority ?? 0,
    creationTime: toIso(job.CreationTime),
    terminationDate: toIso(job.TerminationDate),
    ...toProgress(job.ProgressSummary),
  };
}

export function toOperationSettings(operation: JobOperation | undefined): OperationSetting[] {
  const copy = operation?.S3PutObjectCopy;
  if (copy) {
    return [
      ['Destination bucket', bucketNameFromArn(copy.TargetResource)],
      ['Destination prefix', copy.TargetKeyPrefix ?? ''],
      ['Storage class', copy.StorageClass ?? ''],
    ];
  }
  if (operation?.LambdaInvoke) {
    return [['Lambda function', operation.LambdaInvoke.FunctionArn ?? '']];
  }
  return (operation?.S3PutObjectTagging?.TagSet ?? []).map((tag) => [
    `Tag ${tag.Key ?? ''}`,
    tag.Value ?? '',
  ]);
}

function toFilterTexts(filter: JobManifestGeneratorFilter | undefined): string[] {
  const names = filter?.KeyNameConstraint;
  const texts = [
    ...(names?.MatchAnyPrefix ?? []).map((prefix) => `Prefix: ${prefix}`),
    ...(names?.MatchAnySuffix ?? []).map((suffix) => `Suffix: ${suffix}`),
    ...(names?.MatchAnySubstring ?? []).map((text) => `Contains: ${text}`),
  ];
  if (filter?.CreatedAfter) texts.push(`Created after: ${filter.CreatedAfter.toISOString()}`);
  if (filter?.CreatedBefore) texts.push(`Created before: ${filter.CreatedBefore.toISOString()}`);
  return texts;
}

function toJobManifest(job: JobDescriptor): BatchJobManifest | null {
  if (job.Manifest) {
    return {
      source: 'object',
      format: job.Manifest.Spec?.Format ?? '',
      fields: job.Manifest.Spec?.Fields ?? [],
      objectArn: job.Manifest.Location?.ObjectArn ?? '',
      etag: job.Manifest.Location?.ETag ?? '',
    };
  }
  const generator = job.ManifestGenerator?.S3JobManifestGenerator;
  if (!generator) return null;
  return {
    source: 'generated',
    bucket: bucketNameFromArn(generator.SourceBucket),
    filters: toFilterTexts(generator.Filter),
    savedTo: job.GeneratedManifestDescriptor?.Location?.ObjectArn ?? null,
  };
}

export function toBatchJobDetail(job: JobDescriptor, tags: TagMap): BatchJobDetail {
  return {
    id: job.JobId ?? '',
    description: job.Description ?? null,
    operation: operationName(job.Operation),
    status: job.Status ?? 'New',
    priority: job.Priority ?? 0,
    creationTime: toIso(job.CreationTime),
    terminationDate: toIso(job.TerminationDate),
    ...toProgress(job.ProgressSummary),
    arn: job.JobArn ?? '',
    roleArn: job.RoleArn ?? null,
    isAwaitingConfirmation:
      job.Status === 'Suspended' && job.SuspendedCause === AWAITING_CONFIRMATION,
    failureReasons: (job.FailureReasons ?? []).map((failure) => ({
      code: failure.FailureCode ?? '',
      reason: failure.FailureReason ?? '',
    })),
    operationSettings: toOperationSettings(job.Operation),
    manifest: toJobManifest(job),
    report: {
      isEnabled: job.Report?.Enabled ?? false,
      bucket: job.Report?.Bucket ? bucketNameFromArn(job.Report.Bucket) : null,
      prefix: job.Report?.Prefix ?? null,
      scope: job.Report?.ReportScope ?? null,
    },
    tags,
  };
}
