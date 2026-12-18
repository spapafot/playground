import SpaceBetween from '@cloudscape-design/components/space-between';

import type { Bucket } from '../../../api/types';
import { QueryGate } from '../components/QueryGate';
import { EventNotificationsSection } from '../notifications/EventNotificationsSection';
import { useBucketProperties } from '../s3-queries';
import { mapSection } from '../s3-types';
import { AccessLoggingSection } from './AccessLoggingSection';
import { ArchiveConfigurationsSection } from './ArchiveConfigurationsSection';
import { BucketOverviewSection } from './BucketOverviewSection';
import { EncryptionSection } from './EncryptionSection';
import { ObjectLockSection } from './ObjectLockSection';
import {
  ABAC_DESCRIPTION,
  EVENTBRIDGE_DESCRIPTION,
  EVENTBRIDGE_FIELD_LABEL,
  REQUESTER_PAYS_DESCRIPTION,
  TRANSFER_ACCELERATION_DESCRIPTION,
} from './property-descriptions';
import { StaticWebsiteSection } from './StaticWebsiteSection';
import { SwitchSection } from './SwitchSection';
import { TagsSection } from './TagsSection';
import { VersioningSection } from './VersioningSection';

export function BucketPropertiesTab({ bucket }: { bucket: Bucket }) {
  const query = useBucketProperties(bucket.name);

  return (
    <SpaceBetween size="l">
      <BucketOverviewSection bucket={bucket} />
      <QueryGate query={query} resourceLabel="bucket properties">
        {(properties) => (
          <SpaceBetween size="l">
            <VersioningSection bucketName={bucket.name} section={properties.versioning} />
            <SwitchSection
              bucketName={bucket.name}
              settingId="abac"
              title="Bucket ABAC"
              description={ABAC_DESCRIPTION}
              valueLabel="ABAC status"
              section={properties.abac}
            />
            <TagsSection
              bucketName={bucket.name}
              section={properties.tags}
              isRefreshing={query.isFetching}
              onRefresh={() => void query.refetch()}
            />
            <EncryptionSection bucketName={bucket.name} section={properties.encryption} />
            <ArchiveConfigurationsSection
              bucketName={bucket.name}
              section={properties.archiveConfigurations}
            />
            <AccessLoggingSection bucketName={bucket.name} section={properties.accessLogging} />
            <EventNotificationsSection
              bucketName={bucket.name}
              section={properties.notifications}
            />
            <SwitchSection
              bucketName={bucket.name}
              settingId="eventbridge"
              title="Amazon EventBridge"
              description={EVENTBRIDGE_DESCRIPTION}
              valueLabel={EVENTBRIDGE_FIELD_LABEL}
              formatValue={(enabled) => (enabled ? 'On' : 'Off')}
              section={mapSection(properties.notifications, ({ eventBridgeEnabled }) => ({
                enabled: eventBridgeEnabled,
              }))}
            />
            <SwitchSection
              bucketName={bucket.name}
              settingId="acceleration"
              title="Transfer acceleration"
              description={TRANSFER_ACCELERATION_DESCRIPTION}
              section={properties.transferAcceleration}
            />
            <ObjectLockSection
              bucketName={bucket.name}
              section={properties.objectLock}
              versioning={properties.versioning}
            />
            <SwitchSection
              bucketName={bucket.name}
              settingId="requesterpays"
              title="Requester pays"
              description={REQUESTER_PAYS_DESCRIPTION}
              section={properties.requesterPays}
            />
            <StaticWebsiteSection bucketName={bucket.name} section={properties.website} />
          </SpaceBetween>
        )}
      </QueryGate>
    </SpaceBetween>
  );
}
