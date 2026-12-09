import {
  GetJobCommand,
  ListArtifactsCommand,
  ListJobsCommand,
  StartJobCommand,
  StopJobCommand,
  type Artifact,
  type JobSummary,
} from '@aws-sdk/client-amplify';
import type { AmplifyContext } from '../amplify-context.js';
import { getTextFromEmulator, splitLogLines } from './emulator-requests.js';
import {
  toArtifactDto,
  toJobDto,
  toJobSummaryDto,
  type ArtifactDto,
  type JobDto,
  type JobLogStepDto,
  type JobSummaryDto,
} from './job-mappers.js';

/** ListJobs and ListArtifacts take at most 50 per page. */
const PAGE_SIZE = 50;

export interface JobKey {
  appId: string;
  branchName: string;
  jobId: string;
}

function byNewestJob(first: JobSummaryDto, second: JobSummaryDto): number {
  return Number(second.jobId) - Number(first.jobId);
}

/** Every job of the branch, newest first ("Deployment 3", "Deployment 2", ...). */
export async function listJobs(
  context: AmplifyContext,
  appId: string,
  branchName: string,
): Promise<JobSummaryDto[]> {
  const summaries: JobSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .amplify()
      .send(new ListJobsCommand({ appId, branchName, maxResults: PAGE_SIZE, nextToken }));
    summaries.push(...(page.jobSummaries ?? []));
    nextToken = page.nextToken;
  } while (nextToken);
  return summaries.map(toJobSummaryDto).sort(byNewestJob);
}

export async function getJob(context: AmplifyContext, key: JobKey): Promise<JobDto> {
  const { job } = await context.amplify().send(new GetJobCommand(key));
  return toJobDto(job ?? {});
}

/** Each step's log, read from its pre-signed URL on the emulator, so the URL stays here. */
export async function getJobLog(context: AmplifyContext, key: JobKey): Promise<JobLogStepDto[]> {
  const { job } = await context.amplify().send(new GetJobCommand(key));
  return Promise.all(
    (job?.steps ?? []).map(async (step) => {
      const text = step.logUrl
        ? await getTextFromEmulator(context.emulatorHttp(), context.emulatorEndpoint, step.logUrl)
        : '';
      return {
        stepName: step.stepName ?? '',
        status: step.status ?? 'PENDING',
        lines: splitLogLines(text),
      };
    }),
  );
}

/**
 * A new build of a Git branch. The emulator refuses it for an app without a repository
 * ("Operation not supported for app that was not connected to a repository provider").
 */
export async function startReleaseJob(
  context: AmplifyContext,
  appId: string,
  branchName: string,
): Promise<JobSummaryDto> {
  const { jobSummary } = await context
    .amplify()
    .send(new StartJobCommand({ appId, branchName, jobType: 'RELEASE' }));
  return toJobSummaryDto(jobSummary ?? {});
}

export async function stopJob(context: AmplifyContext, key: JobKey): Promise<JobSummaryDto> {
  const { jobSummary } = await context.amplify().send(new StopJobCommand(key));
  return toJobSummaryDto(jobSummary ?? {});
}

/** The emulator answers 501 today, which the error mapper turns into UNSUPPORTED. */
export async function listArtifacts(context: AmplifyContext, key: JobKey): Promise<ArtifactDto[]> {
  const artifacts: Artifact[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .amplify()
      .send(new ListArtifactsCommand({ ...key, maxResults: PAGE_SIZE, nextToken }));
    artifacts.push(...(page.artifacts ?? []));
    nextToken = page.nextToken;
  } while (nextToken);
  return artifacts.map(toArtifactDto);
}
