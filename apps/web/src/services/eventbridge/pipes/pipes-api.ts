import { request } from '../../../api/client';
import type { TagsChange } from '../eventbridge-types';
import type { CreatePipeInput, PipeDetail, PipeEdit, PipeSummary } from './pipe-types';

const PIPES_PATH = '/eventbridge/pipes';

function pipePath(name: string): string {
  return `${PIPES_PATH}/${encodeURIComponent(name)}`;
}

export const pipesApi = {
  listPipes: async (sourceArn?: string): Promise<PipeSummary[]> => {
    const query = sourceArn ? `?source=${encodeURIComponent(sourceArn)}` : '';
    return (await request<{ pipes: PipeSummary[] }>(`${PIPES_PATH}${query}`)).pipes;
  },

  getPipe: async (name: string): Promise<PipeDetail> =>
    (await request<{ pipe: PipeDetail }>(pipePath(name))).pipe,

  createPipe: (input: CreatePipeInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(PIPES_PATH, { method: 'POST', body: input }),

  updatePipe: (name: string, { input, loaded }: PipeEdit): Promise<{ arn: string }> =>
    request<{ arn: string }>(pipePath(name), { method: 'PUT', body: { ...input, loaded } }),

  startPipe: (name: string): Promise<void> =>
    request<void>(`${pipePath(name)}/start`, { method: 'POST' }),

  stopPipe: (name: string): Promise<void> =>
    request<void>(`${pipePath(name)}/stop`, { method: 'POST' }),

  deletePipe: (name: string): Promise<void> => request<void>(pipePath(name), { method: 'DELETE' }),

  setTags: (name: string, change: TagsChange): Promise<void> =>
    request<void>(`${pipePath(name)}/tags`, { method: 'PUT', body: change }),
};
