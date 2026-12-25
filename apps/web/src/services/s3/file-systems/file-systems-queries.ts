import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { saveWithServiceRole } from '../../../components/save-with-service-role';
import type { ServiceRoleChoice } from '../../../components/service-role';
import { s3Api } from '../s3-api';
import type { TagsChange } from '../s3-types';
import type { PolicyInput } from '../shared/PolicyForm';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import { isSettling } from './file-system-text';
import { fileSystemsApi } from './file-systems-api';
import type {
  CreateFileSystemAccessPointInput,
  CreateFileSystemInput,
  CreateMountTargetInput,
  FileSystemAccessPoint,
  FileSystemAccessPointDetail,
  FileSystemDetail,
  FileSystemSummary,
  MountTarget,
  SecurityGroupsChange,
  SynchronizationChange,
} from './file-systems-types';

/** The API module part that lists and creates the roles S3 Files assumes. */
export const FILES_ROLE_SERVICE_ID = 's3/files';
const POLL_INTERVAL_MS = 1000;

const keys = {
  lists: ['s3', 'file-systems', 'list'] as const,
  list: (bucketName: string) => ['s3', 'file-systems', 'list', bucketName] as const,
  detail: (id: string) => ['s3', 'file-systems', 'detail', id] as const,
  accessPoints: (id: string) => ['s3', 'file-systems', 'access-points', id] as const,
  // Not under accessPoints, so a delete that refreshes the list doesn't fetch the deleted one
  accessPoint: (id: string, accessPointId: string) =>
    ['s3', 'file-systems', 'access-point', id, accessPointId] as const,
  mountTargets: (id: string) => ['s3', 'file-systems', 'mount-targets', id] as const,
};

function pollWhileSettling(items: readonly { status: string }[] | undefined): number | false {
  return items?.some(isSettling) ? POLL_INTERVAL_MS : false;
}

/** Every file system of the account, or those of one bucket. */
export function useFileSystems(bucketName = '') {
  return useQuery<FileSystemSummary[], ApiError>({
    queryKey: keys.list(bucketName),
    queryFn: () => fileSystemsApi.list(bucketName || undefined),
    refetchInterval: ({ state }) => pollWhileSettling(state.data),
  });
}

export function useFileSystem(id: string) {
  return useQuery<FileSystemDetail, ApiError>({
    queryKey: keys.detail(id),
    queryFn: () => fileSystemsApi.get(id),
    refetchInterval: ({ state }) => pollWhileSettling(state.data && [state.data]),
  });
}

export const VERSIONING_REQUIRED_MESSAGE =
  'Your bucket must have versioning enabled to create a file system.';

/** S3 Files refuses a bucket without versioning; the form says so before it makes a role. */
async function checkBucketVersioning(bucketName: string): Promise<void> {
  const { versioning } = await s3Api.getBucketProperties(bucketName);
  if (versioning.status === 'ok' && versioning.value.status !== 'Enabled') {
    throw new Error(VERSIONING_REQUIRED_MESSAGE);
  }
}

type CreateFileSystemRequest = Omit<CreateFileSystemInput, 'roleArn'> & {
  role: ServiceRoleChoice;
};

export function useCreateFileSystem() {
  return useInvalidatingMutation(
    async ({ role, ...input }: CreateFileSystemRequest) => {
      await checkBucketVersioning(input.bucketName);
      return saveWithServiceRole(role, FILES_ROLE_SERVICE_ID, (roleArn) =>
        fileSystemsApi.create({ ...input, roleArn }),
      );
    },
    [keys.lists],
  );
}

export function useDeleteFileSystem() {
  return useInvalidatingMutation(fileSystemsApi.remove, [keys.lists]);
}

export function usePutFileSystemPolicy(id: string) {
  return useInvalidatingMutation(
    (input: PolicyInput) => fileSystemsApi.putPolicy(id, input),
    [keys.detail(id)],
  );
}

export function useDeleteFileSystemPolicy(id: string) {
  return useInvalidatingMutation<void>(() => fileSystemsApi.deletePolicy(id), [keys.detail(id)]);
}

export function useSetSynchronization(id: string) {
  return useInvalidatingMutation(
    (change: SynchronizationChange) => fileSystemsApi.setSynchronization(id, change),
    [keys.detail(id)],
  );
}

/** The "Name" tag is the file system's name, so the lists change too. */
export function useSetFileSystemTags(id: string) {
  return useInvalidatingMutation(
    (change: TagsChange) => fileSystemsApi.setTags(id, change),
    [keys.detail(id), keys.lists],
  );
}

export function useFileSystemAccessPoints(id: string) {
  return useQuery<FileSystemAccessPoint[], ApiError>({
    queryKey: keys.accessPoints(id),
    queryFn: () => fileSystemsApi.listAccessPoints(id),
    refetchInterval: ({ state }) => pollWhileSettling(state.data),
  });
}

export function useCreateFileSystemAccessPoint(id: string) {
  return useInvalidatingMutation(
    (input: CreateFileSystemAccessPointInput) => fileSystemsApi.createAccessPoint(id, input),
    [keys.accessPoints(id)],
  );
}

export function useFileSystemAccessPoint(id: string, accessPointId: string) {
  return useQuery<FileSystemAccessPointDetail, ApiError>({
    queryKey: keys.accessPoint(id, accessPointId),
    queryFn: () => fileSystemsApi.getAccessPoint(id, accessPointId),
    refetchInterval: ({ state }) => pollWhileSettling(state.data && [state.data]),
  });
}

/** Refreshes the list too, which shows the name that the "Name" tag gave the access point. */
export function useSetFileSystemAccessPointTags(id: string, accessPointId: string) {
  return useInvalidatingMutation(
    (change: TagsChange) => fileSystemsApi.setAccessPointTags(id, accessPointId, change),
    [keys.accessPoint(id, accessPointId), keys.accessPoints(id)],
  );
}

export function useDeleteFileSystemAccessPoint(id: string) {
  return useInvalidatingMutation(
    (accessPointId: string) => fileSystemsApi.deleteAccessPoint(id, accessPointId),
    [keys.accessPoints(id)],
  );
}

export function useMountTargets(id: string) {
  return useQuery<MountTarget[], ApiError>({
    queryKey: keys.mountTargets(id),
    queryFn: () => fileSystemsApi.listMountTargets(id),
    refetchInterval: ({ state }) => pollWhileSettling(state.data),
  });
}

export function useCreateMountTarget(id: string) {
  return useInvalidatingMutation(
    (input: CreateMountTargetInput) => fileSystemsApi.createMountTarget(id, input),
    [keys.mountTargets(id)],
  );
}

export function useSetMountTargetSecurityGroups(id: string, mountTargetId: string) {
  return useInvalidatingMutation(
    (change: SecurityGroupsChange) => fileSystemsApi.setSecurityGroups(id, mountTargetId, change),
    [keys.mountTargets(id)],
  );
}

export function useDeleteMountTarget(id: string) {
  return useInvalidatingMutation(
    (mountTargetId: string) => fileSystemsApi.deleteMountTarget(id, mountTargetId),
    [keys.mountTargets(id)],
  );
}
