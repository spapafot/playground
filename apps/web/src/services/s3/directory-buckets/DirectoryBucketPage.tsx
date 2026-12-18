import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { formatDateTime, formatRegion } from '../../../utils/format';
import { AccessPointsTable } from '../access-points/AccessPointsTable';
import { ObjectsTab } from '../objects/ObjectsTab';
import { EncryptionSection } from '../shared/EncryptionSection';
import { PolicySection } from '../shared/PolicySection';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { useTabParam } from '../shared/use-tab-param';
import { useBucketLocation } from '../use-bucket-location';
import { directoryBucketPaths } from './directory-buckets-paths';
import {
  useDeleteDirectoryBucketPolicy,
  useDirectoryBucket,
  useSetDirectoryBucketEncryption,
  useSetDirectoryBucketTags,
  type DirectoryBucketDetail,
} from './directory-buckets-queries';
import { DeleteDirectoryBucketModal, EmptyDirectoryBucketModal } from './DirectoryBucketModals';
import { LifecycleRulesTable } from './LifecycleRulesTable';
import { RequestMetricsTab } from './RequestMetricsTab';

const TAB_IDS = [
  'objects',
  'properties',
  'permissions',
  'metrics',
  'management',
  'access-points',
] as const;

function PropertiesTab({ bucket }: { bucket: DirectoryBucketDetail }) {
  const setEncryption = useSetDirectoryBucketEncryption(bucket.name);
  const setTags = useSetDirectoryBucketTags(bucket.name);

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Bucket overview</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'AWS Region', value: formatRegion(bucket.region) },
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="Bucket ARN" value={bucket.arn} />,
            },
            { label: 'Creation date', value: formatDateTime(bucket.creationDate) },
            { label: 'Location type', value: 'Availability Zone' },
            { label: 'Availability Zone', value: bucket.availabilityZoneId },
            { label: 'Storage class', value: 'S3 Express One Zone' },
          ]}
        />
      </Container>
      <EncryptionSection
        description="Server-side encryption is automatically applied to new objects stored in this bucket."
        encryption={bucket.encryption}
        mutation={setEncryption}
      />
      <ResourceTagsSection resourceType="bucket" tags={bucket.tags} mutation={setTags} />
    </SpaceBetween>
  );
}

function PermissionsTab({ bucket }: { bucket: DirectoryBucketDetail }) {
  const deletePolicy = useDeleteDirectoryBucketPolicy(bucket.name);

  return (
    <PolicySection
      title="Bucket policy"
      description="The bucket policy, written in JSON, provides access to the bucket. Directory buckets always block public access and have no access control lists."
      policy={bucket.policy}
      editPath={directoryBucketPaths.editPolicy(bucket.name)}
      deleteMutation={deletePolicy}
    />
  );
}

export function DirectoryBucketPage() {
  const { bucketName, prefix } = useBucketLocation();
  const navigate = useNavigate();
  const query = useDirectoryBucket(bucketName);
  const { activeTabId, openTab } = useTabParam(TAB_IDS);
  const [openModal, setOpenModal] = useState<'empty' | 'delete' | null>(null);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            isNotFound(query.error) ? undefined : (
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!query.data} onClick={() => setOpenModal('empty')}>
                  Empty
                </Button>
                <Button disabled={!query.data} onClick={() => setOpenModal('delete')}>
                  Delete
                </Button>
              </SpaceBetween>
            )
          }
        >
          {bucketName}
        </Header>
      }
    >
      <ResourceGuard
        resourceType="bucket"
        resourceName={bucketName}
        query={query}
        listPath={directoryBucketPaths.list}
        listText="View all directory buckets"
      >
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
                id: 'properties',
                label: 'Properties',
                content: <PropertiesTab bucket={bucket} />,
              },
              {
                id: 'permissions',
                label: 'Permissions',
                content: <PermissionsTab bucket={bucket} />,
              },
              {
                id: 'metrics',
                label: 'Metrics',
                content: <RequestMetricsTab bucketName={bucket.name} />,
              },
              {
                id: 'management',
                label: 'Management',
                content: <LifecycleRulesTable bucketName={bucket.name} />,
              },
              {
                id: 'access-points',
                label: 'Access Points',
                content: <AccessPointsTable bucketName={bucket.name} bucketType="directory" />,
              },
            ]}
          />
        )}
      </ResourceGuard>
      {openModal === 'empty' && (
        <EmptyDirectoryBucketModal name={bucketName} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'delete' && (
        <DeleteDirectoryBucketModal
          name={bucketName}
          onDismiss={() => setOpenModal(null)}
          onDeleted={() => navigate(directoryBucketPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
