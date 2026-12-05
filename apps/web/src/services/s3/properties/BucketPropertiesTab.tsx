import SpaceBetween from '@cloudscape-design/components/space-between';

import type { Bucket } from '../../../api/types';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { LoadingState } from '../../../components/LoadingState';
import { useBucketProperties } from '../s3-queries';
import { BucketOverviewSection } from './BucketOverviewSection';
import { EncryptionSection } from './EncryptionSection';
import { ObjectLockSection } from './ObjectLockSection';
import { TagsSection } from './TagsSection';
import { VersioningSection } from './VersioningSection';

export function BucketPropertiesTab({ bucket }: { bucket: Bucket }) {
  const {
    data: properties,
    error,
    isPending,
    isFetching,
    refetch,
  } = useBucketProperties(bucket.name);

  return (
    <SpaceBetween size="l">
      <BucketOverviewSection bucket={bucket} />
      {isPending && <LoadingState text="Loading properties" />}
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="bucket properties"
          onRetry={() => void refetch()}
        />
      )}
      {properties && (
        <>
          <VersioningSection bucketName={bucket.name} section={properties.versioning} />
          <TagsSection
            bucketName={bucket.name}
            section={properties.tags}
            isRefreshing={isFetching}
            onRefresh={() => void refetch()}
          />
          <EncryptionSection section={properties.encryption} />
          <ObjectLockSection section={properties.objectLock} />
        </>
      )}
    </SpaceBetween>
  );
}
