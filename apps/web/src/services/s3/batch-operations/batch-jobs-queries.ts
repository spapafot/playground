import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { resolveServiceRoleArn, type ServiceRoleChoice } from '../../../components/service-role';
import type { TagMap } from '../s3-types';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import { isFinished } from './batch-job-format';
import { batchJobsApi } from './batch-jobs-api';
import type { BatchJobDetail, BatchJobSummary, CreateBatchJobInput } from './batch-jobs-types';

/** The API module part that lists and creates the roles of this area. */
export const BATCH_ROLE_SERVICE_ID = 's3/batch-operations';
const POLL_INTERVAL_MS = 2000;

const batchJobKeys = {
  all: ['s3', 'batch-jobs'] as const,
  list: ['s3', 'batch-jobs', 'list'] as const,
  detail: (id: string) => ['s3', 'batch-jobs', 'detail', id] as const,
};

/** A job that waits for "Run job" changes only through the user, so it needs no polling. */
function isMoving(job: Pick<BatchJobSummary, 'status'>): boolean {
  return !isFinished(job.status) && job.status !== 'Suspended' && job.status !== 'Paused';
}

export function useBatchJobs() {
  return useQuery<BatchJobSummary[], ApiError>({
    queryKey: batchJobKeys.list,
    queryFn: batchJobsApi.list,
    refetchInterval: ({ state }) => (state.data?.some(isMoving) ? POLL_INTERVAL_MS : false),
  });
}

export function useBatchJob(id: string) {
  return useQuery<BatchJobDetail, ApiError>({
    queryKey: batchJobKeys.detail(id),
    queryFn: () => batchJobsApi.get(id),
    refetchInterval: ({ state }) => (state.data && isMoving(state.data) ? POLL_INTERVAL_MS : false),
  });
}

export interface CreateBatchJobRequest extends Omit<CreateBatchJobInput, 'roleArn'> {
  role: ServiceRoleChoice;
}

export function useCreateBatchJob() {
  return useInvalidatingMutation(
    async ({ role, ...input }: CreateBatchJobRequest) =>
      batchJobsApi.create({
        ...input,
        roleArn: await resolveServiceRoleArn(role, BATCH_ROLE_SERVICE_ID),
      }),
    [batchJobKeys.list],
  );
}

export function useRunBatchJob() {
  return useInvalidatingMutation(batchJobsApi.run, [batchJobKeys.all]);
}

export function useCancelBatchJob() {
  return useInvalidatingMutation(batchJobsApi.cancel, [batchJobKeys.all]);
}

export function useSetBatchJobPriority() {
  return useInvalidatingMutation(batchJobsApi.setPriority, [batchJobKeys.all]);
}

export function useSetBatchJobTags(id: string) {
  return useInvalidatingMutation(
    (tags: TagMap) => batchJobsApi.setTags(id, tags),
    [batchJobKeys.detail(id)],
  );
}
