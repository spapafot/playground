import { request } from '../../../api/client';
import { branchApiPath } from '../amplify-api';
import type { Artifact, DeploymentSource, Job, JobLogStep, JobSummary } from './deployments-types';

/** The API takes application/zip, application/x-zip-compressed or application/octet-stream. */
const ZIP_CONTENT_TYPE = 'application/zip';

function jobPath(appId: string, branchName: string, jobId: string, suffix = ''): string {
  return branchApiPath(appId, branchName, `/jobs/${encodeURIComponent(jobId)}${suffix}`);
}

/** Manual deployments and the jobs (deployments and Git builds) of a branch. */
export const deploymentsApi = {
  listJobs: async (appId: string, branchName: string): Promise<JobSummary[]> =>
    (await request<{ jobs: JobSummary[] }>(branchApiPath(appId, branchName, '/jobs'))).jobs,

  getJob: async (appId: string, branchName: string, jobId: string): Promise<Job> =>
    (await request<{ job: Job }>(jobPath(appId, branchName, jobId))).job,

  getJobLog: async (appId: string, branchName: string, jobId: string): Promise<JobLogStep[]> =>
    (await request<{ steps: JobLogStep[] }>(jobPath(appId, branchName, jobId, '/log'))).steps,

  listArtifacts: async (appId: string, branchName: string, jobId: string): Promise<Artifact[]> =>
    (await request<{ artifacts: Artifact[] }>(jobPath(appId, branchName, jobId, '/artifacts')))
      .artifacts,

  /** A new build of a Git branch; the emulator refuses it for an app without a repository. */
  startReleaseJob: async (appId: string, branchName: string): Promise<JobSummary> =>
    (
      await request<{ job: JobSummary }>(branchApiPath(appId, branchName, '/jobs'), {
        method: 'POST',
        body: { jobType: 'RELEASE' },
      })
    ).job,

  stopJob: async (appId: string, branchName: string, jobId: string): Promise<JobSummary> =>
    (
      await request<{ job: JobSummary }>(jobPath(appId, branchName, jobId, '/stop'), {
        method: 'POST',
      })
    ).job,

  deploy: async (
    appId: string,
    branchName: string,
    source: DeploymentSource,
  ): Promise<JobSummary> => {
    if (source.kind === 'zip') {
      const path = branchApiPath(appId, branchName, '/deployments');
      return (
        await request<{ job: JobSummary }>(path, {
          method: 'POST',
          rawBody: source.file,
          contentType: ZIP_CONTENT_TYPE,
        })
      ).job;
    }
    const path = branchApiPath(appId, branchName, '/deployments/source');
    return (
      await request<{ job: JobSummary }>(path, {
        method: 'POST',
        body: { sourceUrl: source.sourceUrl, sourceUrlType: source.sourceUrlType },
      })
    ).job;
  },
};
