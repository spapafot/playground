import { request } from '../../api/client';
import type { DataStream } from './kinesis-types';

export const kinesisApi = {
  listDataStreams: async (): Promise<DataStream[]> =>
    (await request<{ streams: DataStream[] }>('/kinesis/streams')).streams,
};
