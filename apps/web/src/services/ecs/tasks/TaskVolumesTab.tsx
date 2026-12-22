import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { ec2Paths } from '../../ec2/ec2-paths';
import { formatEcsStatus } from '../clusters/clusters-format';
import type { ContainerMountPoint, TaskDetail, TaskVolume } from '../clusters/clusters-types';

const VOLUME_TYPE_LABELS: Record<TaskVolume['type'], string> = {
  bind: 'Bind mount',
  ebs: 'Amazon EBS',
  efs: 'Amazon EFS',
};

interface MountPointRow extends ContainerMountPoint {
  id: string;
  containerName: string;
}

function VolumeResource({ volume }: { volume: TaskVolume }) {
  if (!volume.resourceId) return <>{EMPTY_VALUE}</>;
  // Playground has no EFS pages to link to
  if (volume.type !== 'ebs') return <>{volume.resourceId}</>;
  return <RouterLink href={ec2Paths.volume(volume.resourceId)}>{volume.resourceId}</RouterLink>;
}

/** The task page's Volumes tab, built without a capture. */
export function TaskVolumesTab({ task }: { task: TaskDetail }) {
  const mountPoints = task.containers.flatMap((container): MountPointRow[] =>
    container.mountPoints.map((mountPoint) => ({
      ...mountPoint,
      id: `${container.name}:${mountPoint.containerPath}`,
      containerName: container.name,
    })),
  );
  return (
    <SpaceBetween size="l">
      <Table<TaskVolume>
        items={task.volumes}
        trackBy="name"
        header={
          <Header counter={`(${task.volumes.length})`} info={<InfoLink topic="Volumes" />}>
            Volumes
          </Header>
        }
        columnDefinitions={[
          { id: 'name', header: 'Volume name', cell: (row) => row.name, isRowHeader: true },
          { id: 'type', header: 'Volume type', cell: (row) => VOLUME_TYPE_LABELS[row.type] },
          { id: 'resource', header: 'Volume ID', cell: (row) => <VolumeResource volume={row} /> },
          { id: 'status', header: 'Status', cell: (row) => formatEcsStatus(row.status) },
        ]}
        empty={
          <EmptyState title="No volumes" description="The task definition declares no volumes." />
        }
      />
      <Table<MountPointRow>
        items={mountPoints}
        trackBy="id"
        header={
          <Header counter={`(${mountPoints.length})`} info={<InfoLink topic="Mount points" />}>
            Mount points
          </Header>
        }
        columnDefinitions={[
          {
            id: 'container',
            header: 'Container name',
            cell: (row) => row.containerName,
            isRowHeader: true,
          },
          { id: 'volume', header: 'Volume name', cell: (row) => row.volumeName || EMPTY_VALUE },
          { id: 'path', header: 'Container path', cell: (row) => row.containerPath },
          { id: 'readOnly', header: 'Read only', cell: (row) => (row.readOnly ? 'Yes' : 'No') },
        ]}
        empty={<EmptyState title="No mount points" description="No container mounts a volume." />}
      />
    </SpaceBetween>
  );
}
