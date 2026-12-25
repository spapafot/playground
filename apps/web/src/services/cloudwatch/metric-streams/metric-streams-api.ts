import { request } from '../../../api/client';
import type { TagsChange } from '../components/ManageTagsModal';
import type {
  CreateMetricStreamInput,
  MetricStreamDetail,
  MetricStreamEdit,
  MetricStreamSummary,
} from './metric-streams-types';

const BASE_PATH = '/cloudwatch/metric-streams';

function streamPath(name: string): string {
  return `${BASE_PATH}/${encodeURIComponent(name)}`;
}

export const metricStreamsApi = {
  listStreams: async (): Promise<MetricStreamSummary[]> =>
    (await request<{ streams: MetricStreamSummary[] }>(BASE_PATH)).streams,

  getStream: async (name: string): Promise<MetricStreamDetail> =>
    (await request<{ stream: MetricStreamDetail }>(streamPath(name))).stream,

  createStream: async (input: CreateMetricStreamInput): Promise<MetricStreamDetail> =>
    (await request<{ stream: MetricStreamDetail }>(BASE_PATH, { method: 'POST', body: input }))
      .stream,

  updateStream: async (
    name: string,
    { settings, loaded }: MetricStreamEdit,
  ): Promise<MetricStreamDetail> =>
    (
      await request<{ stream: MetricStreamDetail }>(streamPath(name), {
        method: 'PUT',
        body: { ...settings, loaded },
      })
    ).stream,

  deleteStream: async (name: string): Promise<void> => {
    await request<void>(streamPath(name), { method: 'DELETE' });
  },

  setRunning: async (name: string, running: boolean): Promise<void> => {
    await request<void>(`${streamPath(name)}/state`, { method: 'PUT', body: { running } });
  },

  setTags: async (name: string, change: TagsChange): Promise<void> => {
    await request<void>(`${streamPath(name)}/tags`, { method: 'PUT', body: change });
  },
};
