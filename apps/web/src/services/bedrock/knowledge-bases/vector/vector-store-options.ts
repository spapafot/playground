import { useQuery } from '@tanstack/react-query';

import { type ApiError, request } from '../../../../api/client';
import { bedrockKeys } from '../../bedrock-queries';

const VECTOR_BUCKETS_PATH = '/s3/vector-buckets';
const OPTIONS_KEY = [...bedrockKeys.all, 'vector-store-options'];

const ARN_INDEX_NAME = /\/index\/([^/]+)$/;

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

/** The list of the indexes leaves their dimension out, so the chosen one is read on its own. */
export function useVectorIndexDimension(vectorBucketName: string | null, indexArn: string | null) {
  const indexName = ARN_INDEX_NAME.exec(indexArn ?? '')?.[1];
  return useQuery<number | null, ApiError>({
    queryKey: [...OPTIONS_KEY, vectorBucketName, indexName ?? null, 'dimension'],
    queryFn: async () => {
      const bucketPath = `${VECTOR_BUCKETS_PATH}/${encodeURIComponent(vectorBucketName ?? '')}`;
      const path = `${bucketPath}/indexes/${encodeURIComponent(indexName ?? '')}`;
      return (await request<{ index: { dimension: number | null } }>(path)).index.dimension;
    },
    enabled: vectorBucketName !== null && indexName !== undefined,
  });
}
