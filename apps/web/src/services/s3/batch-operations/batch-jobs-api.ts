import { request } from '../../../api/client';
import type { TagsChange } from '../s3-types';
import type { BatchJobDetail, BatchJobSummary, CreateBatchJobInput } from './batch-jobs-types';

const JOBS_PATH = '/s3/batch-jobs';

function jobPath(id: string): string {
  return `${JOBS_PATH}/${encodeURIComponent(id)}`;
}

export const batchJobsApi = {
  list: async () => (await request<{ jobs: BatchJobSummary[] }>(JOBS_PATH)).jobs,
  get: async (id: string) => (await request<{ job: BatchJobDetail }>(jobPath(id))).job,
  create: async (input: CreateBatchJobInput) =>
    (await request<{ job: BatchJobDetail }>(JOBS_PATH, { method: 'POST', body: input })).job,
  setPriority: ({ id, priority }: { id: string; priority: number }) =>
    request<void>(`${jobPath(id)}/priority`, { method: 'PUT', body: { priority } }),
  run: (id: string) =>
    request<void>(`${jobPath(id)}/status`, { method: 'PUT', body: { status: 'Ready' } }),
  cancel: (id: string) =>
    request<void>(`${jobPath(id)}/status`, { method: 'PUT', body: { status: 'Cancelled' } }),
  setTags: (id: string, change: TagsChange) =>
    request<void>(`${jobPath(id)}/tags`, { method: 'PUT', body: change }),
};
