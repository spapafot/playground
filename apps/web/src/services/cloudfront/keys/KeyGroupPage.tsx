import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { UsingDistributions } from '../behaviors/UsingDistributions';
import { orEmpty } from '../cloudfront-format';
import { cloudFrontPaths } from '../cloudfront-paths';
import type { KeyGroupDetail } from '../cloudfront-types';
import { LoadedResource } from '../forms/LoadedResource';
import { DeleteKeyGroupModal } from './DeleteKeyModals';
import { useKeyGroup, usePublicKeys } from './key-queries';
import { keyTypeOf } from './key-type';

/** The keys of a group, by their IDs alone while the list of keys isn't there. */
function KeysOfGroup({ publicKeyIds }: { publicKeyIds: readonly string[] }) {
  const { data: publicKeys } = usePublicKeys();
  return (
    <Table
      header={
        <Header variant="h2" counter={`(${publicKeyIds.length})`}>
          Public keys
        </Header>
      }
      items={publicKeyIds.map((id) => ({ id, key: publicKeys?.find((key) => key.id === id) }))}
      trackBy="id"
      wrapLines
      columnDefinitions={[
        {
          id: 'id',
          header: 'ID',
          cell: ({ id }) => <RouterLink href={cloudFrontPaths.publicKey(id)}>{id}</RouterLink>,
          minWidth: 180,
        },
        { id: 'name', header: 'Name', cell: ({ key }) => orEmpty(key?.name) },
        {
          id: 'type',
          header: 'Type',
          cell: ({ key }) => (
            <span style={{ whiteSpace: 'nowrap' }}>
              {orEmpty(key && keyTypeOf(key.encodedKey))}
            </span>
          ),
        },
      ]}
    />
  );
}

function KeyGroupView({ keyGroup }: { keyGroup: KeyGroupDetail }) {
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const { id, name, description, publicKeyIds, lastModifiedAt, usedBy } = keyGroup;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => navigate(cloudFrontPaths.editKeyGroup(id))}>Edit</Button>
              <Button onClick={() => setIsDeleting(true)}>Delete</Button>
            </SpaceBetween>
          }
        >
          {name || id}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Details</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'ID', value: <CopyableValue label="ID" value={id} /> },
              { label: 'Description', value: orEmpty(description) },
              { label: 'Last modified', value: formatDateTime(lastModifiedAt) },
            ]}
          />
        </Container>
        <KeysOfGroup publicKeyIds={publicKeyIds} />
        <UsingDistributions
          title="Distributions that use this key group"
          emptyDescription="No distribution uses this key group."
          uses={usedBy}
        />
      </SpaceBetween>
      {isDeleting && (
        <DeleteKeyGroupModal
          resource={keyGroup}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(cloudFrontPaths.keyGroups)}
        />
      )}
    </ContentLayout>
  );
}

/** Built without a capture. */
export function KeyGroupPage() {
  const { keyGroupId = '' } = useParams();
  return (
    <LoadedResource
      query={useKeyGroup(keyGroupId)}
      label="key group"
      id={keyGroupId}
      backHref={cloudFrontPaths.keyGroups}
      backText="View all key groups"
    >
      {(keyGroup) => <KeyGroupView keyGroup={keyGroup} />}
    </LoadedResource>
  );
}
