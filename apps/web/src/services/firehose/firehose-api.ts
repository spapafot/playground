import { request } from '../../api/client';
import type { MetricSeries } from '../../components/MetricChart';
import type { MetricTimeWindow } from '../../components/metric-time-range';
import type {
  CreateFirehoseStreamInput,
  FirehoseStream,
  FirehoseStreamDetails,
  PutRecordsResult,
  SectionChange,
  StreamSectionName,
  TagMap,
} from './firehose-types';

function streamPath(name: string, suffix = ''): string {
  return `/firehose/streams/${encodeURIComponent(name)}${suffix}`;
}

export const firehoseApi = {
  listFirehoseStreams: async (): Promise<FirehoseStream[]> =>
    (await request<{ streams: FirehoseStream[] }>('/firehose/streams')).streams,

  getFirehoseStream: async (name: string): Promise<FirehoseStreamDetails> =>
    (await request<{ stream: FirehoseStreamDetails }>(streamPath(name))).stream,

  createFirehoseStream: (input: CreateFirehoseStreamInput): Promise<unknown> =>
    request('/firehose/streams', { method: 'POST', body: input }),

  deleteFirehoseStream: (name: string): Promise<void> =>
    request<void>(streamPath(name), { method: 'DELETE' }),

  saveSection: <Name extends StreamSectionName>(
    streamName: string,
    section: Name,
    change: SectionChange<Name>,
  ): Promise<void> =>
    request<void>(streamPath(streamName, `/${section}`), { method: 'PUT', body: change }),

  saveTags: (streamName: string, change: { tags: TagMap; loaded: TagMap }): Promise<void> =>
    request<void>(streamPath(streamName, '/tags'), { method: 'PUT', body: change }),

  putRecords: async (streamName: string, records: string[]): Promise<PutRecordsResult> =>
    (
      await request<{ result: PutRecordsResult }>(streamPath(streamName, '/records'), {
        method: 'POST',
        body: { records },
      })
    ).result,

  getMetrics: async (streamName: string, window: MetricTimeWindow): Promise<MetricSeries[]> => {
    const query = new URLSearchParams({
      startTime: String(window.startTime.getTime()),
      endTime: String(window.endTime.getTime()),
      period: String(window.period),
    });
    return (await request<{ metrics: MetricSeries[] }>(streamPath(streamName, `/metrics?${query}`)))
      .metrics;
  },
};
