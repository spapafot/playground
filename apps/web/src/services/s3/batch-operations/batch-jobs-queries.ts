import { useQuery } from '@tanstack/react-query';

import { type ApiError, isNotFound } from '../../../api/client';
import { saveWithServiceRole } from '../../../components/save-with-service-role';
import type { ServiceRoleChoice } from '../../../components/service-role';
import { s3Api } from '../s3-api';
import type { TagsChange } from '../s3-types';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import { isFinished } from './batch-job-format';
import { batchJobsApi } from './batch-jobs-api';
import type {
  BatchJobDetail,
  BatchJobSummary,
  BatchManifestInput,
  CreateBatchJobInput,
} from './batch-jobs-types';

/** The API module part that lists and creates the roles of this area. */
export const BATCH_ROLE_SERVICE_ID = 's3/batch-operations';
const POLL_INTERVAL_MS = 2000;
/** S3 checks the role of a new job first, and fails a job whose role does not trust it. */
const PREPARATION_MS = 10_000;

const batchJobKeys = {
  all: ['s3', 'batch-jobs'] as const,
  list: ['s3', 'batch-jobs', 'list'] as const,
  detail: (id: string) => ['s3', 'batch-jobs', 'detail', id] as const,
};

/** Once S3 has prepared it, a job that waits for "Run job" changes only through the user. */
function isMoving(job: Pick<BatchJobSummary, 'status' | 'creationTime'>): boolean {
  if (isFinished(job.status) || job.status === 'Paused') return false;
  if (job.status !== 'Suspended') return true;
  return Date.now() - Date.parse(job.creationTime ?? '') < PREPARATION_MS;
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

/** A CSV manifest that isn't there stops the create before a new role is made. */
async function checkManifest(manifest: BatchManifestInput): Promise<void> {
  if (manifest.source !== 'csv') return;
  try {
    await s3Api.getObject(manifest.bucket, { key: manifest.key });
  } catch (error) {
    if (!isNotFound(error)) throw error;
    const uri = `s3://${manifest.bucket}/${manifest.key}`;
    throw new Error(`The manifest object ${uri} doesn't exist.`, { cause: error });
  }
}

export interface CreateBatchJobRequest extends Omit<CreateBatchJobInput, 'roleArn'> {
  role: ServiceRoleChoice;
}

export function useCreateBatchJob() {
  return useInvalidatingMutation(
    async ({ role, ...input }: CreateBatchJobRequest) => {
      await checkManifest(input.manifest);
      return saveWithServiceRole(role, BATCH_ROLE_SERVICE_ID, (roleArn) =>
        batchJobsApi.create({ ...input, roleArn }),
      );
    },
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
    (change: TagsChange) => batchJobsApi.setTags(id, change),
    [batchJobKeys.detail(id)],
  );
}
