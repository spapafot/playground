import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { formatDateTime, formatRegion } from '../../../utils/format';
import { EncryptionSection } from '../shared/EncryptionSection';
import { PolicySection } from '../shared/PolicySection';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { useTabParam } from '../shared/use-tab-param';
import { FileRemovalSection } from './FileRemovalSection';
import { NamespacesTab } from './NamespacesTab';
import { tableBucketPaths } from './table-buckets-paths';
import {
  useDeleteTableBucketPolicy,
  useSetTableBucketEncryption,
  useSetTableBucketTags,
  useTableBucket,
} from './table-buckets-queries';
import { formatTableStorageClass } from './table-buckets-text';
import type { TableBucketDetail } from './table-buckets-types';
import { DeleteTableBucketModal } from './TableBucketModals';
import {
  EditStorageClassModal,
  TableBucketLoggingSection,
  TableBucketManagementTab,
  TableBucketMetricsTab,
} from './TableBucketSettings';
import { TablesTab } from './TablesTab';

const TAB_IDS = [
  'tables',
  'namespaces',
  'properties',
  'metrics',
  'management',
  'maintenance',
  'permissions',
] as const;

function PropertiesTab({ bucket }: { bucket: TableBucketDetail }) {
  const setEncryption = useSetTableBucketEncryption(bucket.name);
  const setTags = useSetTableBucketTags(bucket.name);
  const [isEditingStorageClass, setIsEditingStorageClass] = useState(false);

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <Button onClick={() => setIsEditingStorageClass(true)}>
                Edit default storage class
              </Button>
            }
          >
            Table bucket overview
          </Header>
        }
      >
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'AWS Region', value: formatRegion(bucket.region) },
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="Table bucket ARN" value={bucket.arn} />,
            },
            { label: 'Creation date', value: formatDateTime(bucket.creationDate) },
            {
              label: 'Default storage class',
              value: formatTableStorageClass(bucket.storageClass),
            },
          ]}
        />
      </Container>
      <EncryptionSection
        description="New tables of this bucket take these settings unless they have their own."
        encryption={bucket.encryption}
        mutation={setEncryption}
        isKeyArnOnly
      />
      <TableBucketLoggingSection bucketName={bucket.name} />
      <ResourceTagsSection resourceType="table bucket" tags={bucket.tags} mutation={setTags} />
      {isEditingStorageClass && (
        <EditStorageClassModal bucket={bucket} onDismiss={() => setIsEditingStorageClass(false)} />
      )}
    </SpaceBetween>
  );
}

function PermissionsTab({ bucket }: { bucket: TableBucketDetail }) {
  const deletePolicy = useDeleteTableBucketPolicy(bucket.name);

  return (
    <PolicySection
      title="Table bucket policy"
      description="The table bucket policy, written in JSON, provides access to the table bucket and its tables. Table buckets always block public access."
      policy={bucket.policy}
      editPath={tableBucketPaths.editBucketPolicy(bucket.name)}
      deleteMutation={deletePolicy}
    />
  );
}

export function TableBucketPage() {
  const { bucket: name = '' } = useParams();
  const navigate = useNavigate();
  const query = useTableBucket(name);
  const { activeTabId, openTab } = useTabParam(TAB_IDS);
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            isNotFound(query.error) ? undefined : (
              <Button disabled={!query.data} onClick={() => setIsDeleting(true)}>
                Delete
              </Button>
            )
          }
        >
          {name}
        </Header>
      }
    >
      <ResourceGuard
        resourceType="table bucket"
        resourceName={name}
        query={query}
        listPath={tableBucketPaths.list}
        listText="View all table buckets"
      >
        {(bucket) => (
          <Tabs
            ariaLabel="Table bucket sections"
            activeTabId={activeTabId}
            onChange={({ detail }) => openTab(detail.activeTabId)}
            tabs={[
              { id: 'tables', label: 'Tables', content: <TablesTab bucketName={bucket.name} /> },
              {
                id: 'namespaces',
                label: 'Namespaces',
                content: <NamespacesTab bucketName={bucket.name} />,
              },
              {
                id: 'properties',
                label: 'Properties',
                content: <PropertiesTab bucket={bucket} />,
              },
              {
                id: 'metrics',
                label: 'Metrics',
                content: <TableBucketMetricsTab bucketName={bucket.name} />,
              },
              {
                id: 'management',
                label: 'Management',
                content: <TableBucketManagementTab bucket={bucket} />,
              },
              {
                id: 'maintenance',
                label: 'Maintenance',
                content: <FileRemovalSection bucket={bucket} />,
              },
              {
                id: 'permissions',
                label: 'Permissions',
                content: <PermissionsTab bucket={bucket} />,
              },
            ]}
          />
        )}
      </ResourceGuard>
      {isDeleting && (
        <DeleteTableBucketModal
          name={name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(tableBucketPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
