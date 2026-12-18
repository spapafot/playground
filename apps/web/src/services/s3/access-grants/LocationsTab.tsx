import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { formatDateTime } from '../../../utils/format';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { accessGrantsPaths } from './access-grants-paths';
import { useAccessGrantsLocations } from './access-grants-queries';
import { SCOPE_MIN_WIDTH } from './access-grants-text';
import type { AccessGrantsLocation } from './access-grants-types';
import { DeregisterLocationModal, EditLocationRoleModal } from './AccessGrantsModals';
import { GrantsResourceTagsModal } from './GrantsResourceTagsModal';

type OpenModal = { kind: 'edit' | 'deregister' | 'tags'; location: AccessGrantsLocation } | null;

export function LocationsTab() {
  const navigate = useNavigate();
  const query = useAccessGrantsLocations();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openRegister = () => navigate(accessGrantsPaths.registerLocation);

  return (
    <>
      <S3ResourceTable
        title="Locations"
        resourceLabel="locations"
        description="A location maps a bucket or a prefix to the IAM role that gives access to it."
        query={query}
        itemKey={(location) => location.id}
        searchText={({ id, scope, roleArn }) => [id, scope, roleArn].join(' ')}
        filterPlaceholder="Find locations"
        emptyDescription="This instance doesn't have any locations. Register one before you create a grant."
        emptyAction={<Button onClick={openRegister}>Register location</Button>}
        defaultSortingField="scope"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'edit', location: selected })}
            >
              Edit IAM role
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'deregister', location: selected })}
            >
              Deregister
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'tags', location: selected })}
            >
              Manage tags
            </Button>
            <Button variant="primary" onClick={openRegister}>
              Register location
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'scope',
            header: 'Location scope',
            cell: ({ scope }) => scope,
            sortingField: 'scope',
            // An S3 path breaks badly; the ARN and identifier columns can wrap instead
            minWidth: SCOPE_MIN_WIDTH,
            isRowHeader: true,
          },
          { id: 'id', header: 'Location ID', cell: ({ id }) => id, sortingField: 'id' },
          {
            id: 'role',
            header: 'IAM role ARN',
            cell: ({ roleArn }) => <CopyableValue label="IAM role ARN" value={roleArn} />,
          },
          {
            id: 'creationDate',
            header: 'Creation date',
            cell: ({ creationDate }) => formatDateTime(creationDate),
            sortingField: 'creationDate',
          },
        ]}
      />
      {openModal?.kind === 'tags' && (
        <GrantsResourceTagsModal
          kind="locations"
          id={openModal.location.id}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'edit' && (
        <EditLocationRoleModal location={openModal.location} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'deregister' && (
        <DeregisterLocationModal
          location={openModal.location}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
