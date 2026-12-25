import { useQuery } from '@tanstack/react-query';

import { type ApiError, request } from '../../../../api/client';
import { bedrockKeys } from '../../bedrock-queries';

const VECTOR_BUCKETS_PATH = '/s3/vector-buckets';
const OPTIONS_KEY = [...bedrockKeys.all, 'vector-store-options'];

interface VectorStoreOption {
  name: string;
  arn: string;
}

/** The S3 service's lookups, cached under this service so that its pickers refresh on their own. */
export function useVectorBucketOptions() {
  return useQuery<VectorStoreOption[], ApiError>({
    queryKey: OPTIONS_KEY,
    queryFn: async () =>
      (await request<{ buckets: VectorStoreOption[] }>(VECTOR_BUCKETS_PATH)).buckets,
  });
}

export function useVectorIndexOptions(vectorBucketName: string | null) {
  return useQuery<VectorStoreOption[], ApiError>({
    queryKey: [...OPTIONS_KEY, vectorBucketName],
    queryFn: async () => {
      const path = `${VECTOR_BUCKETS_PATH}/${encodeURIComponent(vectorBucketName ?? '')}/indexes`;
      return (await request<{ indexes: VectorStoreOption[] }>(path)).indexes;
    },
    enabled: vectorBucketName !== null,
  });
}
