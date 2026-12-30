import { request } from '../../api/client';
import type { MetricSeries } from '../../components/MetricChart';
import type { MetricTimeWindow } from '../../components/metric-time-range';
import type {
  CreateDataStreamInput,
  DataStreamDetails,
  DataStreamListItem,
  PolicySubject,
  ReadPosition,
  RecordsPage,
  Shard,
  StreamConsumer,
  StreamLimits,
  StreamSettingName,
  StreamSettings,
  TagMap,
} from './kinesis-types';

function streamPath(name: string, suffix = ''): string {
  return `/kinesis/streams/${encodeURIComponent(name)}${suffix}`;
}

function consumerPath(streamName: string, consumerId: string, suffix = ''): string {
  return streamPath(streamName, `/consumers/${encodeURIComponent(consumerId)}${suffix}`);
}

function policyPath({ streamName, consumerId }: PolicySubject): string {
  return consumerId
    ? consumerPath(streamName, consumerId, '/policy')
    : streamPath(streamName, '/policy');
}

export const kinesisApi = {
  listDataStreams: async (): Promise<DataStreamListItem[]> =>
    (await request<{ streams: DataStreamListItem[] }>('/kinesis/streams')).streams,

  getDataStream: async (name: string): Promise<DataStreamDetails> =>
    (await request<{ stream: DataStreamDetails }>(streamPath(name))).stream,

  createDataStream: (input: CreateDataStreamInput): Promise<unknown> =>
    request('/kinesis/streams', { method: 'POST', body: input }),

  deleteDataStream: (name: string): Promise<void> =>
    request<void>(streamPath(name), { method: 'DELETE' }),

  getLimits: async (): Promise<StreamLimits> =>
    (await request<{ limits: StreamLimits }>('/kinesis/limits')).limits,

  saveSetting: <Name extends StreamSettingName>(
    streamName: string,
    setting: Name,
    change: { value: StreamSettings[Name]; loaded: StreamSettings[Name] },
  ): Promise<void> =>
    request<void>(streamPath(streamName, `/${setting}`), { method: 'PUT', body: change }),

  saveTags: (streamName: string, change: { tags: TagMap; loaded: TagMap }): Promise<void> =>
    request<void>(streamPath(streamName, '/tags'), { method: 'PUT', body: change }),

  getPolicy: async (subject: PolicySubject): Promise<string | null> =>
    (await request<{ policy: string | null }>(policyPath(subject))).policy,

  savePolicy: (
    subject: PolicySubject,
    change: { policy: string; loaded: string | null },
  ): Promise<void> => request<void>(policyPath(subject), { method: 'PUT', body: change }),

  deletePolicy: (subject: PolicySubject): Promise<void> =>
    request<void>(policyPath(subject), { method: 'DELETE' }),

  listConsumers: async (streamName: string): Promise<StreamConsumer[]> =>
    (await request<{ consumers: StreamConsumer[] }>(streamPath(streamName, '/consumers')))
      .consumers,

  registerConsumer: (streamName: string, name: string): Promise<unknown> =>
    request(streamPath(streamName, '/consumers'), { method: 'POST', body: { name } }),

  deregisterConsumer: (streamName: string, consumerId: string): Promise<void> =>
    request<void>(consumerPath(streamName, consumerId), { method: 'DELETE' }),

  listShards: async (streamName: string): Promise<Shard[]> =>
    (await request<{ shards: Shard[] }>(streamPath(streamName, '/shards'))).shards,

  readRecords: (streamName: string, position: ReadPosition): Promise<RecordsPage> =>
    request<RecordsPage>(streamPath(streamName, '/records/read'), {
      method: 'POST',
      body: position,
    }),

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
