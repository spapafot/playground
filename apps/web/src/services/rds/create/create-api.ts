import { request } from '../../../api/client';
import { encode, RDS_API_PATH } from '../rds-api';
import type { DbCluster, DbInstance, ServedEngine } from '../rds-types';
import type {
  CertificateOption,
  ClusterSnapshotSource,
  ClusterWithInstances,
  CreateClusterRequest,
  CreateInstanceRequest,
  InstanceSnapshotSource,
  KmsKeyOption,
  MigrateSnapshotRequest,
  ModifyClusterRequest,
  ModifyInstanceRequest,
  OptionGroupOption,
  ParameterGroupOption,
  ReadReplicaRequest,
  RestoreClusterRequest,
  RestoreInstanceRequest,
  StorageOption,
  SubnetGroupOption,
  ValidStorage,
} from './create-types';

const OPTIONS_PATH = `${RDS_API_PATH}/create-options`;

export const createApi = {
  createDbInstance: async (body: CreateInstanceRequest): Promise<DbInstance> =>
    (
      await request<{ instance: DbInstance }>(`${RDS_API_PATH}/db-instances`, {
        method: 'POST',
        body,
      })
    ).instance,

  createDbCluster: (body: CreateClusterRequest): Promise<ClusterWithInstances> =>
    request<ClusterWithInstances>(`${RDS_API_PATH}/db-clusters`, { method: 'POST', body }),

  modifyDbInstance: async (id: string, body: ModifyInstanceRequest): Promise<DbInstance> =>
    (
      await request<{ instance: DbInstance }>(`${RDS_API_PATH}/db-instances/${encode(id)}`, {
        method: 'PATCH',
        body,
      })
    ).instance,

  modifyDbCluster: async (id: string, body: ModifyClusterRequest): Promise<DbCluster> =>
    (
      await request<{ cluster: DbCluster }>(`${RDS_API_PATH}/db-clusters/${encode(id)}`, {
        method: 'PATCH',
        body,
      })
    ).cluster,

  listValidModifications: async (id: string): Promise<ValidStorage[]> =>
    (
      await request<{ storage: ValidStorage[] }>(
        `${RDS_API_PATH}/db-instances/${encode(id)}/valid-modifications`,
      )
    ).storage,

  createReadReplica: async (sourceId: string, body: ReadReplicaRequest): Promise<DbInstance> =>
    (
      await request<{ instance: DbInstance }>(
        `${RDS_API_PATH}/db-instances/${encode(sourceId)}/read-replicas`,
        { method: 'POST', body },
      )
    ).instance,

  restoreInstanceToPointInTime: async (
    sourceId: string,
    body: RestoreInstanceRequest,
  ): Promise<DbInstance> =>
    (
      await request<{ instance: DbInstance }>(
        `${RDS_API_PATH}/db-instances/${encode(sourceId)}/restore-point-in-time`,
        { method: 'POST', body },
      )
    ).instance,

  restoreClusterToPointInTime: (
    sourceId: string,
    body: RestoreClusterRequest,
  ): Promise<ClusterWithInstances> =>
    request<ClusterWithInstances>(
      `${RDS_API_PATH}/db-clusters/${encode(sourceId)}/restore-point-in-time`,
      { method: 'POST', body },
    ),

  restoreInstanceFromSnapshot: async (
    snapshotId: string,
    body: RestoreInstanceRequest,
  ): Promise<DbInstance> =>
    (
      await request<{ instance: DbInstance }>(
        `${RDS_API_PATH}/db-snapshots/${encode(snapshotId)}/restore`,
        { method: 'POST', body },
      )
    ).instance,

  restoreClusterFromSnapshot: (
    snapshotId: string,
    body: RestoreClusterRequest,
  ): Promise<ClusterWithInstances> =>
    request<ClusterWithInstances>(
      `${RDS_API_PATH}/db-cluster-snapshots/${encode(snapshotId)}/restore`,
      { method: 'POST', body },
    ),

  migrateSnapshot: (
    snapshotId: string,
    body: MigrateSnapshotRequest,
  ): Promise<ClusterWithInstances> =>
    request<ClusterWithInstances>(`${RDS_API_PATH}/db-snapshots/${encode(snapshotId)}/migrate`, {
      method: 'POST',
      body,
    }),

  listSubnetGroups: async (): Promise<SubnetGroupOption[]> =>
    (await request<{ subnetGroups: SubnetGroupOption[] }>(`${OPTIONS_PATH}/subnet-groups`))
      .subnetGroups,

  listParameterGroups: async (family: string): Promise<ParameterGroupOption[]> =>
    (
      await request<{ parameterGroups: ParameterGroupOption[] }>(
        `${OPTIONS_PATH}/parameter-groups?family=${encode(family)}`,
      )
    ).parameterGroups,

  listClusterParameterGroups: async (family: string): Promise<ParameterGroupOption[]> =>
    (
      await request<{ parameterGroups: ParameterGroupOption[] }>(
        `${OPTIONS_PATH}/cluster-parameter-groups?family=${encode(family)}`,
      )
    ).parameterGroups,

  listOptionGroups: async (
    engine: ServedEngine,
    majorVersion: string,
  ): Promise<OptionGroupOption[]> =>
    (
      await request<{ optionGroups: OptionGroupOption[] }>(
        `${OPTIONS_PATH}/option-groups?engine=${encode(engine)}&majorVersion=${encode(majorVersion)}`,
      )
    ).optionGroups,

  listKmsKeys: async (): Promise<KmsKeyOption[]> =>
    (await request<{ keys: KmsKeyOption[] }>(`${OPTIONS_PATH}/kms-keys`)).keys,

  listCertificates: async (): Promise<CertificateOption[]> =>
    (await request<{ certificates: CertificateOption[] }>(`${OPTIONS_PATH}/certificates`))
      .certificates,

  listStorageOptions: async (
    engine: ServedEngine,
    engineVersion: string,
    instanceClass: string,
  ): Promise<StorageOption[]> => {
    const query = new URLSearchParams({ engine, engineVersion, instanceClass });
    return (
      await request<{ storageOptions: StorageOption[] }>(
        `${OPTIONS_PATH}/storage-options?${query.toString()}`,
      )
    ).storageOptions;
  },

  getInstanceSnapshot: async (id: string): Promise<InstanceSnapshotSource> =>
    (
      await request<{ snapshot: InstanceSnapshotSource }>(
        `${OPTIONS_PATH}/db-snapshots/${encode(id)}`,
      )
    ).snapshot,

  getClusterSnapshot: async (id: string): Promise<ClusterSnapshotSource> =>
    (
      await request<{ snapshot: ClusterSnapshotSource }>(
        `${OPTIONS_PATH}/db-cluster-snapshots/${encode(id)}`,
      )
    ).snapshot,
};
