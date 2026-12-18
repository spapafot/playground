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
import { RouterLink } from '../../../components/RouterLink';
import { useCopyText } from '../../../components/use-copy-text';
import { formatDateTime, formatRegion } from '../../../utils/format';
import { EncryptionSection } from '../shared/EncryptionSection';
import { PolicySection } from '../shared/PolicySection';
import { ResourceGuard } from '../shared/ResourceGuard';
import { ResourceTagsSection } from '../shared/ResourceTagsSection';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { ServerAccessLoggingSection } from '../shared/ServerAccessLoggingSection';
import { useTabParam } from '../shared/use-tab-param';
import { vectorBucketPaths } from './vector-buckets-paths';
import {
  useDeleteVectorBucketPolicy,
  usePutVectorBucketLogging,
  useSetVectorBucketTags,
  useVectorBucket,
  useVectorIndexes,
} from './vector-buckets-queries';
import type { VectorBucketDetail } from './vector-buckets-types';
import { DeleteVectorBucketModal, DeleteVectorIndexModal } from './VectorBucketModals';
import { INDEX_MODE_NAMES } from './vector-text';

const TAB_IDS = ['indexes', 'properties', 'permissions'] as const;

type OpenIndexModal = { kind: 'delete'; indexName: string } | null;

function IndexesTab({ bucketName }: { bucketName: string }) {
  const navigate = useNavigate();
  const copyText = useCopyText();
  const query = useVectorIndexes(bucketName);
  const [openModal, setOpenModal] = useState<OpenIndexModal>(null);
  const openCreate = () => navigate(vectorBucketPaths.createIndex(bucketName));

  return (
    <>
      <S3ResourceTable
        title="Vector indexes"
        resourceLabel="vector indexes"
        description="A vector index holds vectors of one size and finds the nearest ones."
        query={query}
        itemKey={(index) => index.name}
        filterPlaceholder="Find vector indexes by name"
        emptyDescription="This vector bucket doesn't have any vector indexes."
        emptyAction={<Button onClick={openCreate}>Create vector index</Button>}
        defaultSortingField="name"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="copy"
              disabled={!selected}
              onClick={() => void copyText('Vector index ARN', selected?.arn ?? '')}
            >
              Copy ARN
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', indexName: selected.name })}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create vector index
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: ({ name }) => (
              <RouterLink href={vectorBucketPaths.index({ bucketName, indexName: name })}>
                {name}
              </RouterLink>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
          {
            id: 'creationDate',
            header: 'Creation date',
            cell: ({ creationDate }) => formatDateTime(creationDate),
            sortingField: 'creationDate',
          },
        ]}
      />
      {openModal && (
        <DeleteVectorIndexModal
          id={{ bucketName, indexName: openModal.indexName }}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}

function PropertiesTab({ bucket }: { bucket: VectorBucketDetail }) {
  const setTags = useSetVectorBucketTags(bucket.name);
  const putLogging = usePutVectorBucketLogging(bucket.name);

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Vector bucket overview</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'AWS Region', value: formatRegion(bucket.region) },
            {
              label: 'Amazon Resource Name (ARN)',
              value: <CopyableValue label="Vector bucket ARN" value={bucket.arn} />,
            },
            { label: 'Creation date', value: formatDateTime(bucket.creationDate) },
            {
              label: 'Default index mode',
              value: INDEX_MODE_NAMES[bucket.defaultIndexMode] ?? bucket.defaultIndexMode,
            },
          ]}
        />
      </Container>
      <EncryptionSection
        title="Encryption"
        description="The encryption of a vector bucket can't be changed after it is created."
        encryption={bucket.encryption}
      />
      <ServerAccessLoggingSection
        resourceType="vector bucket"
        logging={bucket.logging}
        mutation={putLogging}
      />
      <ResourceTagsSection resourceType="vector bucket" tags={bucket.tags} mutation={setTags} />
    </SpaceBetween>
  );
}

function PermissionsTab({ bucket }: { bucket: VectorBucketDetail }) {
  const deletePolicy = useDeleteVectorBucketPolicy(bucket.name);

  return (
    <PolicySection
      title="Vector bucket policy"
      description="The vector bucket policy, written in JSON, provides access to the vector bucket and its indexes. Vector buckets always block public access."
      policy={bucket.policy}
      editPath={vectorBucketPaths.editPolicy(bucket.name)}
      deleteMutation={deletePolicy}
    />
  );
}

export function VectorBucketPage() {
  const { bucket: name = '' } = useParams();
  const navigate = useNavigate();
  const query = useVectorBucket(name);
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
        resourceType="vector bucket"
        resourceName={name}
        query={query}
        listPath={vectorBucketPaths.list}
        listText="View all vector buckets"
      >
        {(bucket) => (
          <Tabs
            ariaLabel="Vector bucket sections"
            activeTabId={activeTabId}
            onChange={({ detail }) => openTab(detail.activeTabId)}
            tabs={[
              {
                id: 'indexes',
                label: 'Vector indexes',
                content: <IndexesTab bucketName={bucket.name} />,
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
            ]}
          />
        )}
      </ResourceGuard>
      {isDeleting && (
        <DeleteVectorBucketModal
          name={name}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(vectorBucketPaths.list)}
        />
      )}
    </ContentLayout>
  );
}
