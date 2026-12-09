import {
  CreateDeploymentCommand,
  StartDeploymentCommand,
  StopJobCommand,
} from '@aws-sdk/client-amplify';
import type { AmplifyContext } from '../amplify-context.js';
import {
  allowAmplifyToReadBucket,
  normalizeSourceUrl,
  parseS3Location,
} from './deployment-source.js';
import { putFileToEmulator, type LocalFile } from './emulator-requests.js';
import { toJobSummaryDto, type JobSummaryDto, type SourceUrlTypeDto } from './job-mappers.js';

export interface SourceDeploymentInput {
  sourceUrl: string;
  sourceUrlType: SourceUrlTypeDto;
}

/**
 * The emulator keeps a created but unstarted deployment PENDING and then refuses every later
 * deployment on the branch, so a failed upload or start cancels the job it created.
 */
async function stopAbandonedJob(
  context: AmplifyContext,
  appId: string,
  branchName: string,
  jobId: string,
): Promise<void> {
  try {
    await context.amplify().send(new StopJobCommand({ appId, branchName, jobId }));
  } catch {
    // The caller rethrows the error that abandoned the job, which says more than this one
  }
}

/** CreateDeployment, the upload of the zip to the emulator, then StartDeployment. */
export async function deployZip(
  context: AmplifyContext,
  appId: string,
  branchName: string,
  archive: LocalFile,
): Promise<JobSummaryDto> {
  const { jobId, zipUploadUrl } = await context
    .amplify()
    .send(new CreateDeploymentCommand({ appId, branchName }));
  if (!jobId) throw new Error(`CreateDeployment returned no job for ${branchName}.`);
  try {
    if (!zipUploadUrl) throw new Error(`CreateDeployment returned no upload URL for job ${jobId}.`);
    await putFileToEmulator(
      context.emulatorHttp(),
      context.emulatorEndpoint,
      zipUploadUrl,
      archive,
    );
    const { jobSummary } = await context
      .amplify()
      .send(new StartDeploymentCommand({ appId, branchName, jobId }));
    return toJobSummaryDto(jobSummary ?? { jobId });
  } catch (error) {
    await stopAbandonedJob(context, appId, branchName, jobId);
    throw error;
  }
}

/**
 * StartDeployment from an S3 location or an http(s) URL. For S3 the bucket policy first gets the
 * statements that let Amplify read it; an http(s) source fails on the emulator, which opens no
 * outbound connection.
 */
export async function deployFromSource(
  context: AmplifyContext,
  appId: string,
  branchName: string,
  input: SourceDeploymentInput,
): Promise<JobSummaryDto> {
  const sourceUrl = normalizeSourceUrl(input.sourceUrl, input.sourceUrlType);
  const location = parseS3Location(sourceUrl);
  if (location) await allowAmplifyToReadBucket(context.s3(), location.bucket);
  const { jobSummary } = await context.amplify().send(
    new StartDeploymentCommand({
      appId,
      branchName,
      sourceUrl,
      sourceUrlType: input.sourceUrlType,
    }),
  );
  return toJobSummaryDto(jobSummary ?? {});
}
