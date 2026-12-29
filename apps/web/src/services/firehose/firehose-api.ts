import { request } from '../../api/client';
import type { FirehoseStream } from './firehose-types';

export const firehoseApi = {
  listFirehoseStreams: async (): Promise<FirehoseStream[]> =>
    (await request<{ streams: FirehoseStream[] }>('/firehose/streams')).streams,
};
