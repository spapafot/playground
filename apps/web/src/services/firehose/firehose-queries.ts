import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { firehoseApi } from './firehose-api';
import type { FirehoseStream } from './firehose-types';

export const firehoseKeys = {
  streams: ['firehose', 'streams'] as const,
};

export function useFirehoseStreams(): UseQueryResult<FirehoseStream[], ApiError> {
  return useQuery<FirehoseStream[], ApiError>({
    queryKey: firehoseKeys.streams,
    queryFn: firehoseApi.listFirehoseStreams,
  });
}
