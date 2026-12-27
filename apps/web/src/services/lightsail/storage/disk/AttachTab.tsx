import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { InstanceSelect } from '../../components/InstanceSelect';
import { lightsailPaths } from '../../lightsail-paths';
import { useAttachDisk, useDetachDisk, useDisks } from '../../lightsail-queries';
import type { DiskSummary } from '../../lightsail-types';
import { nextFreeDiskPath } from '../storage-format';

const DISK_PATH_PATTERN = /^\/dev\/xvd[b-p]$/;
// Instances that are gone or going cannot take a disk
const UNAVAILABLE_INSTANCE_STATES = new Set(['shutting-down', 'terminated']);

interface AttachedSectionProps {
  disk: DiskSummary;
  isDetaching: boolean;
  onDetach: () => void;
}

function AttachedSection({ disk, isDetaching, onDetach }: AttachedSectionProps) {
  const instanceName = disk.attachedTo ?? '';
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Stop the instance before you detach the disk: the emulator refuses a detach while the instance runs."
          actions={
            <DoubleClickGuard>
              <Button loading={isDetaching} onClick={onDetach}>
                Detach
              </Button>
            </DoubleClickGuard>
          }
        >
          Attached instance
        </Header>
      }
    >
      <KeyValuePairs
        columns={2}
        items={[
          {
            label: 'Instance',
            value: (
              <RouterLink href={lightsailPaths.instance(instanceName)}>{instanceName}</RouterLink>
            ),
          },
          { label: 'Disk path', value: disk.path ?? EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}

function diskPathError(diskPath: string, usedPaths: readonly (string | null)[]): string | null {
  if (!DISK_PATH_PATTERN.test(diskPath)) return 'Use a device path from /dev/xvdb to /dev/xvdp.';
  if (usedPaths.includes(diskPath)) return `Another disk of the instance uses ${diskPath}.`;
  return null;
}

interface AttachSectionProps {
  disk: DiskSummary;
  isAttaching: boolean;
  onAttach: (instanceName: string, diskPath: string) => void;
}

function AttachSection({ disk, isAttaching, onAttach }: AttachSectionProps) {
  const disks = useDisks();
  const [instanceName, setInstanceName] = useState<string | null>(null);
  const [editedPath, setEditedPath] = useState<string | null>(null);
  const [isSubmitted, setSubmitted] = useState(false);
  const usedPaths = (disks.data ?? [])
    .filter((candidate) => candidate.attachedTo !== null && candidate.attachedTo === instanceName)
    .map((candidate) => candidate.path);
  const diskPath = editedPath ?? nextFreeDiskPath(usedPaths) ?? '';
  const pathError = diskPathError(diskPath, usedPaths);
  const zone = disk.location.availabilityZone;

  function attach(): void {
    setSubmitted(true);
    if (!instanceName || pathError) return;
    onAttach(instanceName, diskPath);
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={`Attach the disk to an instance in ${zone}. The instance can be running.`}
        >
          Attach to an instance
        </Header>
      }
    >
      <SpaceBetween size="m">
        {disk.state === 'pending' && (
          <Box variant="p">The disk can be attached once it is available.</Box>
        )}
        <FormField
          label="Instance"
          errorText={isSubmitted && !instanceName ? 'Choose an instance.' : null}
        >
          <InstanceSelect
            value={instanceName}
            onChange={(name) => {
              setInstanceName(name);
              setEditedPath(null);
            }}
            filter={(instance) =>
              instance.location.availabilityZone === zone &&
              !UNAVAILABLE_INSTANCE_STATES.has(instance.state)
            }
            placeholder={`Choose an instance in ${zone}`}
          />
        </FormField>
        <FormField
          label="Disk path"
          description="The device name the instance sees the disk as."
          constraintText="/dev/xvdb to /dev/xvdp; /dev/xvda is the system disk."
          errorText={isSubmitted ? pathError : null}
        >
          <Input value={diskPath} onChange={({ detail }) => setEditedPath(detail.value)} />
        </FormField>
        <Box>
          <DoubleClickGuard>
            <Button
              variant="primary"
              disabled={disk.state !== 'available'}
              loading={isAttaching}
              onClick={attach}
            >
              Attach
            </Button>
          </DoubleClickGuard>
        </Box>
      </SpaceBetween>
    </Container>
  );
}

interface AttachTabProps {
  disk: DiskSummary;
  /** Called after a detach is accepted; the disk lets go of the instance a moment later. */
  onDetached: () => void;
}

/**
 * Attach (built without a capture): the attached instance with Detach, or an instance picker in
 * the disk's zone with a device path. The mutations live here, not in the two sections: the
 * refetch after an attach swaps the sections, and an unmounted section would lose its callbacks.
 */
export function AttachTab({ disk, onDetached }: AttachTabProps) {
  const attachDisk = useAttachDisk();
  const detachDisk = useDetachDisk();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function attach(instanceName: string, diskPath: string): void {
    attachDisk.mutate(
      { diskName: disk.name, instanceName, diskPath },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Attached ${disk.name} to ${instanceName} at ${diskPath}.`,
          }),
        onError: (error) => reportError(error, `Failed to attach ${disk.name}`),
      },
    );
  }

  function detach(): void {
    const instanceName = disk.attachedTo ?? '';
    detachDisk.mutate(disk.name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Detaching ${disk.name} from ${instanceName}.` });
        onDetached();
      },
      onError: (error) => reportError(error, `Failed to detach ${disk.name}`),
    });
  }

  return disk.isAttached && disk.attachedTo ? (
    <AttachedSection disk={disk} isDetaching={detachDisk.isPending} onDetach={detach} />
  ) : (
    <AttachSection disk={disk} isAttaching={attachDisk.isPending} onAttach={attach} />
  );
}
