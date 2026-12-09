import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { amplifyQueryKeys, invalidateAmplifyApp } from '../amplify-queries';
import { deploymentsApi } from './deployments-api';
import { isJobUnfinished, JOB_POLL_INTERVAL_MS } from './deployment-format';
import type { DeploymentSource, Job, JobLogStep, JobSummary } from './deployments-types';

export const deploymentQueryKeys = {
  jobs: (appId: string, branchName: string) =>
    [...amplifyQueryKeys.app(appId), 'jobs', branchName] as const,
  job: (appId: string, branchName: string, jobId: string) =>
    [...amplifyQueryKeys.app(appId), 'jobs', branchName, jobId] as const,
  log: (appId: string, branchName: string, jobId: string) =>
    [...amplifyQueryKeys.app(appId), 'jobs', branchName, jobId, 'log'] as const,
};

function hasUnfinishedJob(jobs: readonly JobSummary[] | undefined): boolean {
  return (jobs ?? []).some((job) => isJobUnfinished(job.status));
}

/**
 * The branch's jobs, newest first; refreshes every 2 seconds while one is unfinished. Pass no
 * branch name to wait (All apps knows an app's production branch only after its branch list).
 */
export function useBranchJobs(
  appId: string,
  branchName: string | undefined,
): UseQueryResult<JobSummary[], ApiError> {
  return useQuery<JobSummary[], ApiError>({
    queryKey: deploymentQueryKeys.jobs(appId, branchName ?? ''),
    queryFn: () => deploymentsApi.listJobs(appId, branchName ?? ''),
    enabled: branchName !== undefined,
    refetchInterval: (query) => (hasUnfinishedJob(query.state.data) ? JOB_POLL_INTERVAL_MS : false),
  });
}

/** One job with its steps; refreshes while unfinished. Disabled until a job is chosen. */
export function useJob(
  appId: string,
  branchName: string,
  jobId: string | undefined,
): UseQueryResult<Job, ApiError> {
  return useQuery<Job, ApiError>({
    queryKey: deploymentQueryKeys.job(appId, branchName, jobId ?? ''),
    queryFn: () => deploymentsApi.getJob(appId, branchName, jobId ?? ''),
    enabled: jobId !== undefined,
    refetchInterval: (query) =>
      query.state.data && isJobUnfinished(query.state.data.status) ? JOB_POLL_INTERVAL_MS : false,
  });
}

/** The log lines of a job's steps; refetched with the job while it runs. */
export function useJobLog(
  appId: string,
  branchName: string,
  jobId: string | undefined,
  isUnfinished: boolean,
): UseQueryResult<JobLogStep[], ApiError> {
  return useQuery<JobLogStep[], ApiError>({
    queryKey: deploymentQueryKeys.log(appId, branchName, jobId ?? ''),
    queryFn: () => deploymentsApi.getJobLog(appId, branchName, jobId ?? ''),
    enabled: jobId !== undefined,
    refetchInterval: isUnfinished ? JOB_POLL_INTERVAL_MS : false,
  });
}

export function useDeploy(
  appId: string,
  branchName: string,
): UseMutationResult<JobSummary, ApiError, DeploymentSource> {
  const queryClient = useQueryClient();
  return useMutation<JobSummary, ApiError, DeploymentSource>({
    mutationFn: (source) => deploymentsApi.deploy(appId, branchName, source),
    onSettled: () => invalidateAmplifyApp(queryClient, appId),
  });
}

/**
 * Stops every unfinished job of the branch: the way out after CreateDeployment refused because
 * an earlier deployment never finished. Returns the IDs it stopped.
 */
export function useStopUnfinishedJobs(
  appId: string,
  branchName: string,
): UseMutationResult<string[], ApiError, void> {
  const queryClient = useQueryClient();
  return useMutation<string[], ApiError, void>({
    mutationFn: async () => {
      const jobs = await deploymentsApi.listJobs(appId, branchName);
      const unfinished = jobs.filter(
        (job) => isJobUnfinished(job.status) && job.status !== 'CANCELLING',
      );
      await Promise.all(
        unfinished.map((job) => deploymentsApi.stopJob(appId, branchName, job.jobId)),
      );
      return unfinished.map((job) => job.jobId);
    },
    onSettled: () => invalidateAmplifyApp(queryClient, appId),
  });
}

export function useStopJob(
  appId: string,
  branchName: string,
): UseMutationResult<JobSummary, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<JobSummary, ApiError, string>({
    mutationFn: (jobId) => deploymentsApi.stopJob(appId, branchName, jobId),
    onSettled: () => invalidateAmplifyApp(queryClient, appId),
  });
}
