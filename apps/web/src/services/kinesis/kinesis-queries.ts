import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { kinesisApi } from './kinesis-api';
import type { DataStream } from './kinesis-types';

export const kinesisKeys = {
  streams: ['kinesis', 'streams'] as const,
};

export function useDataStreams(): UseQueryResult<DataStream[], ApiError> {
  return useQuery<DataStream[], ApiError>({
    queryKey: kinesisKeys.streams,
    queryFn: kinesisApi.listDataStreams,
  });
}
