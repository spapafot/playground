import { request } from '../../../api/client';
import type {
  CopyVolumeInput,
  CreateVolumeInput,
  InstanceOption,
  ModifyVolumeInput,
  VolumeModificationSummary,
  VolumeSummary,
} from './volumes-types';

const VOLUMES_API_PATH = '/ec2/volumes';

function volumePath(volumeId: string): string {
  return `${VOLUMES_API_PATH}/${encodeURIComponent(volumeId)}`;
}

export const volumesApi = {
  listVolumes: async (): Promise<VolumeSummary[]> =>
    (await request<{ volumes: VolumeSummary[] }>(VOLUMES_API_PATH)).volumes,

  getVolume: async (volumeId: string): Promise<VolumeSummary> =>
    (await request<{ volume: VolumeSummary }>(volumePath(volumeId))).volume,

  listModifications: async (volumeId: string): Promise<VolumeModificationSummary[]> =>
    (
      await request<{ modifications: VolumeModificationSummary[] }>(
        `${volumePath(volumeId)}/modifications`,
      )
    ).modifications,

  /** Instances that are not terminated, all or those of one Availability Zone. */
  listInstanceOptions: async (availabilityZone?: string): Promise<InstanceOption[]> => {
    const query = availabilityZone
      ? `?availabilityZone=${encodeURIComponent(availabilityZone)}`
      : '';
    return (
      await request<{ instances: InstanceOption[] }>(`${VOLUMES_API_PATH}/instance-options${query}`)
    ).instances;
  },

  createVolume: async (input: CreateVolumeInput): Promise<VolumeSummary> =>
    (await request<{ volume: VolumeSummary }>(VOLUMES_API_PATH, { method: 'POST', body: input }))
      .volume,

  copyVolume: async (volumeId: string, input: CopyVolumeInput): Promise<VolumeSummary> =>
    (
      await request<{ volume: VolumeSummary }>(`${volumePath(volumeId)}/copy`, {
        method: 'POST',
        body: input,
      })
    ).volume,

  getAutoEnableIo: async (volumeId: string): Promise<boolean> =>
    (await request<{ autoEnableIo: boolean }>(`${volumePath(volumeId)}/auto-enable-io`))
      .autoEnableIo,

  setAutoEnableIo: (volumeId: string, autoEnableIo: boolean): Promise<void> =>
    request<void>(`${volumePath(volumeId)}/auto-enable-io`, {
      method: 'PUT',
      body: { autoEnableIo },
    }),

  modifyVolume: (volumeId: string, input: ModifyVolumeInput): Promise<unknown> =>
    request<unknown>(volumePath(volumeId), { method: 'PATCH', body: input }),

  deleteVolume: (volumeId: string): Promise<void> =>
    request<void>(volumePath(volumeId), { method: 'DELETE' }),

  attachVolume: (volumeId: string, instanceId: string, device: string): Promise<void> =>
    request<void>(`${volumePath(volumeId)}/attach`, {
      method: 'POST',
      body: { instanceId, device },
    }),

  detachVolume: (volumeId: string, options: { force: boolean }): Promise<void> =>
    request<void>(`${volumePath(volumeId)}/detach`, { method: 'POST', body: options }),
};
