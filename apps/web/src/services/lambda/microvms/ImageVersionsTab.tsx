import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { lambdaPaths } from '../lambda-paths';
import {
  useDeleteImageVersion,
  useSetImageVersionStatus,
  type MicrovmImageDetail,
  type MicrovmImageVersion,
} from './microvms-api';
import { MicrovmState } from './MicrovmState';

export function ImageVersionsTab({ image }: { image: MicrovmImageDetail }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setStatus = useSetImageVersionStatus(image.name);
  const deleteVersion = useDeleteImageVersion(image.name);
  const [selectedVersion, setSelectedVersion] = useState<string | null>(null);
  const selected = image.versions.find((item) => item.version === selectedVersion) ?? null;
  const [deleting, setDeleting] = useState<MicrovmImageVersion | null>(null);
  const isActive = selected?.status === 'ACTIVE';

  function toggleStatus(): void {
    if (!selected) return;
    const status = isActive ? 'INACTIVE' : 'ACTIVE';
    setStatus.mutate(
      { version: selected.version, status },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Version ${selected.version} was ${isActive ? 'deactivated' : 'activated'}.`,
          });
          setSelectedVersion(null);
        },
        onError: (error) => reportError(error, `Failed to change version ${selected.version}`),
      },
    );
  }

  return (
    <>
      <Table
        items={image.versions}
        trackBy="version"
        variant="container"
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) =>
          setSelectedVersion(detail.selectedItems[0]?.version ?? null)
        }
        ariaLabels={{
          itemSelectionLabel: (_selection, item) => `Select version ${item.version}`,
          selectionGroupLabel: 'Version selection',
        }}
        columnDefinitions={[
          {
            id: 'version',
            header: 'Version',
            cell: (item) => (
              <RouterLink href={lambdaPaths.microvmImageVersion(image.name, item.version)}>
                {item.version}
              </RouterLink>
            ),
            isRowHeader: true,
          },
          {
            id: 'state',
            header: 'Build state',
            cell: (item) => <MicrovmState state={item.state} />,
          },
          { id: 'status', header: 'Status', cell: (item) => <MicrovmState state={item.status} /> },
          {
            id: 'description',
            header: 'Description',
            cell: (item) => item.description || EMPTY_VALUE,
          },
          {
            id: 'base',
            header: 'Base image version',
            cell: (item) => item.baseImageVersion ?? EMPTY_VALUE,
          },
          { id: 'createdAt', header: 'Created', cell: (item) => formatDateTime(item.createdAt) },
        ]}
        header={
          <Header
            variant="h2"
            counter={`(${image.versions.length})`}
            description="New MicroVMs run the latest active version unless you choose another. An inactive version runs no new MicroVMs."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!selected} onClick={() => setDeleting(selected)}>
                  Delete
                </Button>
                <Button disabled={!selected} loading={setStatus.isPending} onClick={toggleStatus}>
                  {isActive || !selected ? 'Deactivate' : 'Activate'}
                </Button>
              </SpaceBetween>
            }
          >
            Versions
          </Header>
        }
        empty={<EmptyState title="No versions" description="This image has no versions." />}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="version"
          name={deleting.version}
          resourceKey={deleting.version}
          mutation={deleteVersion}
          onDismiss={() => {
            setDeleting(null);
            setSelectedVersion(null);
          }}
        />
      )}
    </>
  );
}
