import type { LaunchVolumeInput, TaskDefinitionDetail } from '../clusters/clusters-types';

/** The EBS volume that Run task makes for a volume "configured at deployment". */

export type FileSystemType = LaunchVolumeInput['fileSystemType'];

export const FILE_SYSTEM_LABELS: Record<FileSystemType, string> = {
  xfs: 'XFS',
  ext4: 'ext4',
  ext3: 'ext3',
};
const WHOLE_NUMBER = /^\d+$/;
const MIN_SIZE_GIB = 1;
const MAX_SIZE_GIB = 16_384;
export const VOLUME_SIZE_CONSTRAINT = `From ${MIN_SIZE_GIB} to ${MAX_SIZE_GIB} GiB.`;

export interface LaunchVolumeValues {
  sizeInGiB: string;
  fileSystemType: FileSystemType;
  deleteOnTermination: boolean;
  /** null for ecsInfrastructureRole, which the API makes when it is missing. */
  infrastructureRoleArn: string | null;
}

export const DEFAULT_LAUNCH_VOLUME: LaunchVolumeValues = {
  sizeInGiB: '20',
  fileSystemType: 'xfs',
  deleteOnTermination: true,
  infrastructureRoleArn: null,
};

/** The name of the volume the task definition leaves to the deployment, or null. */
export function launchVolumeName(taskDefinition: TaskDefinitionDetail | undefined): string | null {
  const volume = taskDefinition?.volumes?.find(({ configuredAtLaunch }) => configuredAtLaunch);
  return volume?.name ?? null;
}

/** A service stores the volume's settings, but the emulator never creates the volume. */
export function serviceVolumeWarning(volumeName: string): string {
  return (
    `The task definition leaves the volume ${volumeName} to the deployment. The emulator creates ` +
    'such volumes only for Run task: the tasks of a service start without it and write to their ' +
    'ephemeral storage.'
  );
}

/** EventBridge can't configure the volume, on AWS either. */
export function scheduleVolumeWarning(volumeName: string): string {
  return (
    `The task definition leaves the volume ${volumeName} to the deployment, which a schedule ` +
    "can't configure. Its tasks will not start."
  );
}

export function validateVolumeSize(sizeInGiB: string): string | null {
  const size = Number(sizeInGiB);
  const isInRange =
    WHOLE_NUMBER.test(sizeInGiB.trim()) && size >= MIN_SIZE_GIB && size <= MAX_SIZE_GIB;
  return isInRange ? null : `Enter a size from ${MIN_SIZE_GIB} to ${MAX_SIZE_GIB} GiB.`;
}

export function toLaunchVolumeInput(name: string, values: LaunchVolumeValues): LaunchVolumeInput {
  return {
    name,
    sizeInGiB: Number(values.sizeInGiB),
    fileSystemType: values.fileSystemType,
    deleteOnTermination: values.deleteOnTermination,
    infrastructureRoleArn: values.infrastructureRoleArn ?? undefined,
  };
}
