import SpaceBetween from '@cloudscape-design/components/space-between';

import { DEFAULT_REGION } from '../../../config';
import type { Bucket } from '../../../api/types';
import { QueryGate } from '../components/QueryGate';
import { isDirectoryBucketName } from '../directory-buckets/directory-bucket-name';
import { useBucketProperties } from '../s3-queries';
import type { ObjectDetail, ObjectRef } from '../s3-types';
import { ManagementOverviewSection } from './ManagementOverviewSection';
import { ObjectLockSection } from './ObjectLockSection';
import { ObjectMetadataSection } from './ObjectMetadataSection';
import { ObjectOverviewSection } from './ObjectOverviewSection';
import {
  ChecksumsSection,
  ObjectEncryptionSection,
  StorageClassSection,
} from './ObjectSettingsSections';

interface ObjectPropertiesTabProps {
  bucket: Bucket;
  objectRef: ObjectRef;
  object: ObjectDetail;
}

export function ObjectPropertiesTab({ bucket, objectRef, object }: ObjectPropertiesTabProps) {
  const bucketProperties = useBucketProperties(bucket.name);
  const sectionProps = { bucketName: bucket.name, objectRef, object };
  // Directory buckets have no versioning, replication or Object Lock to show
  const hasBucketSettings = !isDirectoryBucketName(bucket.name);
  return (
    <SpaceBetween size="l">
      <ObjectOverviewSection
        bucketName={bucket.name}
        region={bucket.region || DEFAULT_REGION}
        object={object}
      />
      {hasBucketSettings && (
        <QueryGate query={bucketProperties} resourceLabel="bucket properties">
          {({ versioning }) => (
            <ManagementOverviewSection
              bucketName={bucket.name}
              versioning={versioning}
              object={object}
            />
          )}
        </QueryGate>
      )}
      <StorageClassSection {...sectionProps} />
      <ObjectEncryptionSection {...sectionProps} />
      <ChecksumsSection object={object} />
      <ObjectMetadataSection {...sectionProps} />
      {hasBucketSettings && (
        <QueryGate query={bucketProperties} resourceLabel="Object Lock settings">
          {({ objectLock }) => <ObjectLockSection {...sectionProps} objectLock={objectLock} />}
        </QueryGate>
      )}
    </SpaceBetween>
  );
}
