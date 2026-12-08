import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../../components/EmptyState';
import { EMPTY_VALUE } from '../../../../config';
import type { TaskDefinition, Volume } from '../task-definitions-types';

const VOLUME_TYPES: Record<string, string> = {
  efsVolumeConfiguration: 'EFS',
  fsxWindowsFileServerVolumeConfiguration: 'FSx for Windows File Server',
  dockerVolumeConfiguration: 'Docker volume',
  configuredAtLaunch: 'Configure at deployment',
};

function volumeType(volume: Volume): string {
  const member = Object.keys(VOLUME_TYPES).find((key) => volume[key] !== undefined);
  return (member && VOLUME_TYPES[member]) ?? 'Bind mount';
}

/** Ephemeral storage and volumes with their mount points (built without a capture). */
export function StorageTab({ taskDefinition }: { taskDefinition: TaskDefinition }) {
  const volumes = taskDefinition.volumes ?? [];
  const containers = taskDefinition.containerDefinitions ?? [];
  const size = taskDefinition.ephemeralStorage?.sizeInGiB;

  function mountPointsOf(volumeName: string | undefined): string {
    const mounts = containers.flatMap((container) =>
      (container.mountPoints ?? [])
        .filter((mountPoint) => mountPoint.sourceVolume === volumeName)
        .map((mountPoint) => `${container.name}: ${mountPoint.containerPath}`),
    );
    return mounts.length === 0 ? EMPTY_VALUE : mounts.join(', ');
  }

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Ephemeral storage</Header>}>
        <KeyValuePairs
          items={[{ label: 'Amount', value: size ? `${size} GiB` : 'Default (20 GiB)' }]}
        />
      </Container>
      <Table
        items={volumes}
        trackBy="name"
        variant="container"
        header={<Header counter={`(${volumes.length})`}>Volumes</Header>}
        empty={<EmptyState title="No volumes" description="No volumes to display." />}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Volume name',
            cell: (volume) => volume.name ?? EMPTY_VALUE,
            isRowHeader: true,
          },
          { id: 'type', header: 'Type', cell: volumeType },
          {
            id: 'mountPoints',
            header: 'Mount points',
            cell: (volume) => mountPointsOf(volume.name),
          },
        ]}
      />
    </SpaceBetween>
  );
}
