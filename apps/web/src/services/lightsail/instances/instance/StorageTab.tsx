import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { formatStorage } from '../../lightsail-format';
import { lightsailPaths } from '../../lightsail-paths';
import { useAttachDisk, useDetachDisk, useDisks } from '../../lightsail-queries';
import type { DiskSummary } from '../../lightsail-types';
import { nextDiskPath, orDash } from '../instances-format';
import type { InstanceDetail } from '../instances-types';

interface AttachDiskModalProps {
  instance: InstanceDetail;
  /** Disks that can be attached: unattached, available, in the instance's zone. */
  candidates: readonly DiskSummary[];
  diskPath: string;
  onDismiss: () => void;
}

/** "Attach disk" (built without a capture): the disk gets the next free device path. */
function AttachDiskModal({ instance, candidates, diskPath, onDismiss }: AttachDiskModalProps) {
  const [diskName, setDiskName] = useState<string | null>(candidates[0]?.name ?? null);
  const attachDisk = useAttachDisk();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const options = candidates.map((disk) => ({
    value: disk.name,
    label: disk.name,
    description: formatStorage(disk.sizeInGb),
  }));

  function confirm(): void {
    if (!diskName) return;
    attachDisk.mutate(
      { diskName, instanceName: instance.name, diskPath },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Attached ${diskName} to ${instance.name} at ${diskPath}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to attach ${diskName}`),
      },
    );
  }

  return (
    <Modal
      visible
      header="Attach disk"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button
                variant="primary"
                disabled={!diskName}
                loading={attachDisk.isPending}
                onClick={confirm}
              >
                Attach
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <FormField
          label="Disk"
          description={`Disks that are not attached, in ${instance.location.availabilityZone}.`}
        >
          <Select
            selectedOption={options.find((option) => option.value === diskName) ?? null}
            onChange={({ detail }) => setDiskName(detail.selectedOption.value ?? null)}
            options={options}
            ariaLabel="Disk"
            placeholder="Choose a disk"
          />
        </FormField>
        <KeyValuePairs items={[{ label: 'Disk path', value: diskPath }]} />
      </SpaceBetween>
    </Modal>
  );
}

/**
 * Storage (built without a capture): the system disk, then the attached block storage disks with
 * Detach and "Attach disk". The emulator refuses Detach while the instance runs (409).
 */
export function StorageTab({ instance }: { instance: InstanceDetail }) {
  const disks = useDisks();
  const detachDisk = useDetachDisk();
  const followLink = useFollowLink();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selected, setSelected] = useState<DiskSummary | null>(null);
  const [isAttaching, setAttaching] = useState(false);
  const systemDisk = instance.disks.find((disk) => disk.isSystemDisk);
  const attached = (disks.data ?? []).filter((disk) => disk.attachedTo === instance.name);
  const candidates = (disks.data ?? []).filter(
    (disk) =>
      !disk.isAttached &&
      disk.state === 'available' &&
      disk.location.availabilityZone === instance.location.availabilityZone,
  );
  const diskPath = nextDiskPath([
    ...instance.disks.map((disk) => disk.path),
    ...attached.map((disk) => disk.path),
  ]);
  const selectedDisk = selected ? attached.find((disk) => disk.name === selected.name) : undefined;

  function detach(): void {
    if (!selectedDisk) return;
    detachDisk.mutate(selectedDisk.name, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Detached ${selectedDisk.name} from ${instance.name}.`,
        });
        setSelected(null);
      },
      onError: (error) => reportError(error, `Failed to detach ${selectedDisk.name}`),
    });
  }

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">System disk</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Disk path', value: orDash(systemDisk?.path) },
            {
              label: 'Size',
              value:
                systemDisk?.sizeInGb === null || systemDisk?.sizeInGb === undefined
                  ? orDash(null)
                  : `${formatStorage(systemDisk.sizeInGb)} SSD`,
            },
            { label: 'State', value: <ResourceStateIndicator state={systemDisk?.state} /> },
          ]}
        />
      </Container>
      {disks.error && (
        <ResourceErrorAlert
          error={disks.error}
          resourceLabel="disks"
          onRetry={() => void disks.refetch()}
        />
      )}
      <Table
        items={attached}
        loading={disks.isPending}
        loadingText="Loading disks"
        trackBy="name"
        selectionType="single"
        selectedItems={selectedDisk ? [selectedDisk] : []}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems[0] ?? null)}
        ariaLabels={{
          selectionGroupLabel: 'Disk selection',
          itemSelectionLabel: (_selection, disk) => `Select ${disk.name}`,
          tableLabel: 'Attached disks',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${attached.length})`}
            description="Block storage disks attached to this instance. Stop the instance before you detach a disk."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <DoubleClickGuard>
                  <Button disabled={!selectedDisk} loading={detachDisk.isPending} onClick={detach}>
                    Detach
                  </Button>
                </DoubleClickGuard>
                <Button href={lightsailPaths.createDisk} onFollow={followLink}>
                  Create disk
                </Button>
                <Button
                  disabled={candidates.length === 0 || diskPath === null}
                  onClick={() => setAttaching(true)}
                >
                  Attach disk
                </Button>
              </SpaceBetween>
            }
          >
            Attached disks
          </Header>
        }
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (disk) => (
              <RouterLink href={lightsailPaths.disk(disk.name)}>{disk.name}</RouterLink>
            ),
            isRowHeader: true,
          },
          { id: 'size', header: 'Size', cell: (disk) => formatStorage(disk.sizeInGb) },
          { id: 'path', header: 'Disk path', cell: (disk) => orDash(disk.path) },
          {
            id: 'state',
            header: 'State',
            cell: (disk) => <ResourceStateIndicator state={disk.state} />,
          },
        ]}
        empty={
          <EmptyState
            title="No attached disks"
            description={
              candidates.length > 0
                ? 'Attach a disk to add storage to this instance.'
                : `There is no unattached disk in ${instance.location.availabilityZone}. Create one to add storage.`
            }
          />
        }
      />
      {isAttaching && diskPath && (
        <AttachDiskModal
          instance={instance}
          candidates={candidates}
          diskPath={diskPath}
          onDismiss={() => setAttaching(false)}
        />
      )}
    </SpaceBetween>
  );
}
