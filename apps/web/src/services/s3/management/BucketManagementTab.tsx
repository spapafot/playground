import SpaceBetween from '@cloudscape-design/components/space-between';

import type { Bucket } from '../../../api/types';
import { QueryGate } from '../components/QueryGate';
import { InventoryConfigurationsSection } from './inventory/InventoryConfigurationsSection';
import { LifecycleSection } from './lifecycle/LifecycleSection';
import { useBucketManagement } from './management-api';
import { ReplicationRulesSection } from './replication/ReplicationRulesSection';

export function BucketManagementTab({ bucket }: { bucket: Bucket }) {
  return (
    <QueryGate query={useBucketManagement(bucket.name)} resourceLabel="management settings">
      {({ lifecycle, replication, inventory }) => (
        <SpaceBetween size="l">
          <LifecycleSection bucketName={bucket.name} section={lifecycle} />
          <ReplicationRulesSection bucketName={bucket.name} section={replication} />
          <InventoryConfigurationsSection bucketName={bucket.name} section={inventory} />
        </SpaceBetween>
      )}
    </QueryGate>
  );
}
