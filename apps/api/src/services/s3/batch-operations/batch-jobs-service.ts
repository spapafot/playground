import { randomUUID } from 'node:crypto';
import { HeadObjectCommand } from '@aws-sdk/client-s3';
import {
  CreateJobCommand,
  DeleteJobTaggingCommand,
  DescribeJobCommand,
  GetJobTaggingCommand,
  ListJobsCommand,
  PutJobTaggingCommand,
  UpdateJobPriorityCommand,
  UpdateJobStatusCommand,
  type RequestedJobStatus,
} from '@aws-sdk/client-s3-control';
import {
  collectPages,
  fromS3Tags,
  notFound,
  toOptionalS3Tags,
  toS3Tags,
} from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import { readBack } from '../../shared/read-back.js';
import { applyTagsChange, type TagsChange } from '../../shared/save-tags.js';
import { toBatchJobDetail, toBatchJobSummary } from './batch-job-mappers.js';
import {
  toCsvManifest,
  toJobOperation,
  toJobReport,
  toManifestGenerator,
} from './batch-job-requests.js';
import type {
  BatchJobDetail,
  BatchJobSummary,
  BatchManifestInput,
  CreateBatchJobInput,
} from './batch-jobs-types.js';

const JOB_NOT_FOUND_MESSAGE = 'Job not found';

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

/** Every job call answers an unknown job with a 400; the web expects a 404. */
async function withJobNotFound<Value>(call: () => Promise<Value>): Promise<Value> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof Error && error.message.includes(JOB_NOT_FOUND_MESSAGE)) {
      throw notFound('NoSuchJob', 'The job does not exist.');
    }
    throw error;
  }
}

export async function listBatchJobs(context: S3AreaContext): Promise<BatchJobSummary[]> {
  const AccountId = await context.accountId();
  const jobs = await collectPages(async (NextToken) => {
    const page = await context.s3Control().send(new ListJobsCommand({ AccountId, NextToken }));
    return { items: page.Jobs, nextToken: page.NextToken };
  });
  return jobs.map(toBatchJobSummary);
}

export async function getBatchJob(context: S3AreaContext, id: string): Promise<BatchJobDetail> {
  const AccountId = await context.accountId();
  const client = context.s3Control();
  return withJobNotFound(async () => {
    const { Job: job } = await client.send(new DescribeJobCommand({ AccountId, JobId: id }));
    if (!job) throw notFound('NoSuchJob', 'The job does not exist.');
    const { Tags } = await client.send(new GetJobTaggingCommand({ AccountId, JobId: id }));
    return toBatchJobDetail(job, fromS3Tags(Tags));
  });
}

function manifestError(name: string, httpStatusCode: number, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

/** HeadObject answers have no body, so its errors carry only a status and "UnknownError". */
async function getManifestETag(context: S3AreaContext, bucket: string, key: string) {
  const uri = `s3://${bucket}/${key}`;
  try {
    const { ETag } = await context.s3().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return (ETag ?? '').replaceAll('"', '');
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (status === HTTP_NOT_FOUND) {
      throw manifestError('NoSuchKey', status, `The manifest object ${uri} doesn't exist.`);
    }
    if (status === HTTP_FORBIDDEN) {
      const message = `The manifest object ${uri} can't be read: access is denied.`;
      throw manifestError('AccessDenied', status, message);
    }
    throw error;
  }
}

async function toManifestInput(context: S3AreaContext, manifest: BatchManifestInput) {
  if (manifest.source === 'generated') {
    return { ManifestGenerator: toManifestGenerator(manifest) };
  }
  // CreateJob takes the manifest's ETag, which makes sure that the job reads this version of it
  const eTag = await getManifestETag(context, manifest.bucket, manifest.key);
  return { Manifest: toCsvManifest(manifest, eTag) };
}

/** Creates the job as the console does: it waits until somebody confirms it with "Run job". */
export async function createBatchJob(
  context: S3AreaContext,
  input: CreateBatchJobInput,
): Promise<BatchJobDetail> {
  const response = await context.s3Control().send(
    new CreateJobCommand({
      AccountId: await context.accountId(),
      ClientRequestToken: randomUUID(),
      ConfirmationRequired: true,
      Description: input.description,
      Priority: input.priority,
      RoleArn: input.roleArn,
      Operation: toJobOperation(input.operation),
      Report: toJobReport(input.report),
      Tags: toOptionalS3Tags(input.tags),
      ...(await toManifestInput(context, input.manifest)),
    }),
  );
  return readBack('The job was created', () => getBatchJob(context, response.JobId ?? ''));
}

export async function setBatchJobPriority(
  context: S3AreaContext,
  id: string,
  priority: number,
): Promise<void> {
  const AccountId = await context.accountId();
  await withJobNotFound(() =>
    context
      .s3Control()
      .send(new UpdateJobPriorityCommand({ AccountId, JobId: id, Priority: priority })),
  );
}

/** "Ready" runs a job that waits for its confirmation, "Cancelled" stops one. */
export async function setBatchJobStatus(
  context: S3AreaContext,
  id: string,
  status: RequestedJobStatus,
): Promise<void> {
  const AccountId = await context.accountId();
  await withJobNotFound(() =>
    context
      .s3Control()
      .send(new UpdateJobStatusCommand({ AccountId, JobId: id, RequestedJobStatus: status })),
  );
}

export async function setBatchJobTags(
  context: S3AreaContext,
  id: string,
  change: TagsChange,
): Promise<void> {
  const AccountId = await context.accountId();
  const client = context.s3Control();
  await withJobNotFound(async () => {
    // PutJobTagging replaces every tag, so the ones of others go with it
    const { Tags } = await client.send(new GetJobTaggingCommand({ AccountId, JobId: id }));
    const tags = applyTagsChange(fromS3Tags(Tags), change);
    if (Object.keys(tags).length === 0) {
      await client.send(new DeleteJobTaggingCommand({ AccountId, JobId: id }));
      return;
    }
    await client.send(new PutJobTaggingCommand({ AccountId, JobId: id, Tags: toS3Tags(tags) }));
  });
}
