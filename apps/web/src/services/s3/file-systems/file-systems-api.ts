import { request } from '../../../api/client';
import type { TagsChange } from '../s3-types';
import type { PolicyInput } from '../shared/PolicyForm';
import type {
  CreatedFileSystem,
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

const FILE_SYSTEMS_PATH = '/s3/file-systems';

function fileSystemPath(id: string): string {
  return `${FILE_SYSTEMS_PATH}/${encodeURIComponent(id)}`;
}

export const fileSystemsApi = {
  list: async (bucketName?: string) => {
    const query = bucketName ? `?bucketName=${encodeURIComponent(bucketName)}` : '';
    return (await request<{ fileSystems: FileSystemSummary[] }>(`${FILE_SYSTEMS_PATH}${query}`))
      .fileSystems;
  },
  get: async (id: string) =>
    (await request<{ fileSystem: FileSystemDetail }>(fileSystemPath(id))).fileSystem,
  create: (input: CreateFileSystemInput) =>
    request<CreatedFileSystem>(FILE_SYSTEMS_PATH, { method: 'POST', body: input }),
  remove: (id: string) => request<void>(fileSystemPath(id), { method: 'DELETE' }),
  putPolicy: (id: string, input: PolicyInput) =>
    request<void>(`${fileSystemPath(id)}/policy`, { method: 'PUT', body: input }),
  deletePolicy: (id: string) => request<void>(`${fileSystemPath(id)}/policy`, { method: 'DELETE' }),
  setSynchronization: (id: string, change: SynchronizationChange) =>
    request<void>(`${fileSystemPath(id)}/synchronization`, {
      method: 'PUT',
      body: change,
    }),
  setTags: (id: string, change: TagsChange) =>
    request<void>(`${fileSystemPath(id)}/tags`, { method: 'PUT', body: change }),

  listAccessPoints: async (id: string) =>
    (
      await request<{ accessPoints: FileSystemAccessPoint[] }>(
        `${fileSystemPath(id)}/access-points`,
      )
    ).accessPoints,
  createAccessPoint: async (id: string, input: CreateFileSystemAccessPointInput) =>
    (
      await request<{ accessPoint: { id: string } }>(`${fileSystemPath(id)}/access-points`, {
        method: 'POST',
        body: input,
      })
    ).accessPoint,
  getAccessPoint: async (id: string, accessPointId: string) =>
    (
      await request<{ accessPoint: FileSystemAccessPointDetail }>(
        `${fileSystemPath(id)}/access-points/${encodeURIComponent(accessPointId)}`,
      )
    ).accessPoint,
  setAccessPointTags: (id: string, accessPointId: string, change: TagsChange) =>
    request<void>(`${fileSystemPath(id)}/access-points/${encodeURIComponent(accessPointId)}/tags`, {
      method: 'PUT',
      body: change,
    }),
  deleteAccessPoint: (id: string, accessPointId: string) =>
    request<void>(`${fileSystemPath(id)}/access-points/${encodeURIComponent(accessPointId)}`, {
      method: 'DELETE',
    }),

  listMountTargets: async (id: string) =>
    (await request<{ mountTargets: MountTarget[] }>(`${fileSystemPath(id)}/mount-targets`))
      .mountTargets,
  createMountTarget: async (id: string, input: CreateMountTargetInput) =>
    (
      await request<{ mountTarget: { id: string } }>(`${fileSystemPath(id)}/mount-targets`, {
        method: 'POST',
        body: input,
      })
    ).mountTarget,
  setSecurityGroups: (id: string, mountTargetId: string, change: SecurityGroupsChange) =>
    request<void>(
      `${fileSystemPath(id)}/mount-targets/${encodeURIComponent(mountTargetId)}/security-groups`,
      { method: 'PUT', body: change },
    ),
  deleteMountTarget: (id: string, mountTargetId: string) =>
    request<void>(`${fileSystemPath(id)}/mount-targets/${encodeURIComponent(mountTargetId)}`, {
      method: 'DELETE',
    }),
};
