import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Tabs from '@cloudscape-design/components/tabs';
import { useSearchParams } from 'react-router-dom';

import { InfoLink } from '../../components/InfoLink';
import { AccessPointsTable } from './access-points/AccessPointsTable';
import { FileSystemsTable } from './file-systems/FileSystemsTable';
import { BucketGuard } from './components/BucketGuard';
import { BucketManagementTab } from './management/BucketManagementTab';
import { BucketMetadataTab } from './metadata-tables/BucketMetadataTab';
import { BucketMetricsTab } from './metrics/BucketMetricsTab';
import { ObjectsTab } from './objects/ObjectsTab';
import { BucketPermissionsTab } from './permissions/BucketPermissionsTab';
import { BucketPropertiesTab } from './properties/BucketPropertiesTab';
import {
  BUCKET_TAB_IDS,
  DEFAULT_BUCKET_TAB,
  PREFIX_PARAM,
  TAB_PARAM,
  type BucketTabId,
} from './s3-paths';
import { useBucketLocation } from './use-bucket-location';

function isBucketTabId(value: string | null): value is BucketTabId {
  return BUCKET_TAB_IDS.some((tabId) => tabId === value);
}

export function BucketDetailPage() {
  const { bucketName, prefix } = useBucketLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get(TAB_PARAM);
  const activeTabId = isBucketTabId(requestedTab) ? requestedTab : DEFAULT_BUCKET_TAB;

  function openTab(tabId: string): void {
    const nextParams = new URLSearchParams();
    if (tabId !== DEFAULT_BUCKET_TAB) {
      nextParams.set(TAB_PARAM, tabId);
    }
    // The folder belongs to the Objects tab only; the settings tabs are bucket-wide.
    if (tabId === DEFAULT_BUCKET_TAB && prefix) {
      nextParams.set(PREFIX_PARAM, prefix);
    }
    setSearchParams(nextParams);
  }

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="buckets" />}>
          {bucketName}
        </Header>
      }
    >
      <BucketGuard bucketName={bucketName}>
        {(bucket) => (
          <Tabs
            ariaLabel="Bucket sections"
            activeTabId={activeTabId}
            onChange={({ detail }) => openTab(detail.activeTabId)}
            tabs={[
              {
                id: 'objects',
                label: 'Objects',
                content: <ObjectsTab bucketName={bucket.name} prefix={prefix} />,
              },
              {
                id: 'metadata',
                label: 'Metadata',
                content: <BucketMetadataTab bucket={bucket} />,
              },
              {
                id: 'properties',
                label: 'Properties',
                content: <BucketPropertiesTab bucket={bucket} />,
              },
              {
                id: 'permissions',
                label: 'Permissions',
                content: <BucketPermissionsTab bucket={bucket} />,
              },
              {
                id: 'metrics',
                label: 'Metrics',
                content: <BucketMetricsTab bucket={bucket} />,
              },
              {
                id: 'management',
                label: 'Management',
                content: <BucketManagementTab bucket={bucket} />,
              },
              {
                id: 'file-systems',
                label: 'File systems',
                content: <FileSystemsTable bucketName={bucket.name} />,
              },
              {
                id: 'access-points',
                label: 'Access Points',
                content: <AccessPointsTable bucketName={bucket.name} />,
              },
            ]}
          />
        )}
      </BucketGuard>
    </ContentLayout>
  );
}
