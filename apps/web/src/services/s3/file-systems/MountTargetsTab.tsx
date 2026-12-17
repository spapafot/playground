import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { EMPTY_VALUE } from '../../../config';
import { S3ResourceTable } from '../shared/S3ResourceTable';
import { STATUS_COLUMN_WIDTH } from './file-system-text';
import { useMountTargets } from './file-systems-queries';
import type { MountTarget } from './file-systems-types';
import { DeleteMountTargetModal } from './FileSystemModals';
import { FileSystemStatus } from './FileSystemStatus';
import { CreateMountTargetModal, EditMountTargetModal } from './MountTargetModals';

type OpenModal =
  | { kind: 'create' }
  | { kind: 'edit'; mountTarget: MountTarget }
  | { kind: 'delete'; id: string }
  | null;

export function MountTargetsTab({ fileSystemId }: { fileSystemId: string }) {
  const query = useMountTargets(fileSystemId);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const openCreate = () => setOpenModal({ kind: 'create' });
  const closeModal = () => setOpenModal(null);

  return (
    <>
      <S3ResourceTable
        title="Mount targets"
        resourceLabel="mount targets"
        description="A mount target is the address that compute resources in an Availability Zone mount the file system from."
        query={query}
        itemKey={(mountTarget) => mountTarget.id}
        searchText={(mountTarget) => Object.values(mountTarget).join(' ')}
        filterPlaceholder="Find mount targets"
        emptyDescription="This file system doesn't have any mount targets, so no compute resource can mount it."
        emptyAction={<Button onClick={openCreate}>Create mount target</Button>}
        defaultSortingField="availabilityZoneId"
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'edit', mountTarget: selected })}
            >
              Edit
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', id: selected.id })}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create mount target
            </Button>
          </SpaceBetween>
        )}
        columnDefinitions={[
          {
            id: 'id',
            header: 'Mount target ID',
            cell: ({ id }) => id,
            sortingField: 'id',
            isRowHeader: true,
          },
          {
            id: 'status',
            header: 'Status',
            minWidth: STATUS_COLUMN_WIDTH,
            cell: ({ status }) => <FileSystemStatus status={status} />,
            sortingField: 'status',
          },
          {
            id: 'availabilityZoneId',
            header: 'Availability Zone ID',
            cell: ({ availabilityZoneId }) => availabilityZoneId ?? EMPTY_VALUE,
            sortingField: 'availabilityZoneId',
          },
          { id: 'subnetId', header: 'Subnet ID', cell: ({ subnetId }) => subnetId },
          {
            id: 'ipAddress',
            header: 'IP address',
            cell: ({ ipAddress }) => ipAddress ?? EMPTY_VALUE,
          },
          {
            id: 'networkInterfaceId',
            header: 'Network interface ID',
            cell: ({ networkInterfaceId }) => networkInterfaceId ?? EMPTY_VALUE,
          },
          {
            id: 'securityGroups',
            header: 'Security groups',
            cell: ({ securityGroupIds }) => securityGroupIds.join(', ') || EMPTY_VALUE,
          },
        ]}
      />
      {openModal?.kind === 'create' && (
        <CreateMountTargetModal
          fileSystemId={fileSystemId}
          currentVpcId={query.data?.[0]?.vpcId ?? null}
          onDismiss={closeModal}
        />
      )}
      {openModal?.kind === 'edit' && (
        <EditMountTargetModal
          fileSystemId={fileSystemId}
          mountTarget={openModal.mountTarget}
          onDismiss={closeModal}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteMountTargetModal
          fileSystemId={fileSystemId}
          id={openModal.id}
          onDismiss={closeModal}
        />
      )}
    </>
  );
}
