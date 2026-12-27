import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { rdsKeys, useRdsMutation } from '../rds-queries';
import type { DbCluster, DbInstance, ServedEngine } from '../rds-types';
import { createApi } from './create-api';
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

const PICKERS = [...rdsKeys.area('pickers'), 'create'] as const;

/** The create area's query keys, under ['rds', 'pickers', 'create'] and the resource keys. */
export const createKeys = {
  pickers: PICKERS,
  subnetGroups: [...PICKERS, 'subnet-groups'] as const,
  parameterGroups: (family: string) => [...PICKERS, 'parameter-groups', family] as const,
  clusterParameterGroups: (family: string) =>
    [...PICKERS, 'cluster-parameter-groups', family] as const,
  optionGroups: (engine: string, majorVersion: string) =>
    [...PICKERS, 'option-groups', engine, majorVersion] as const,
  fittingGroups: (engine: string, engineVersion: string, names: readonly string[]) =>
    [...PICKERS, 'fitting-groups', engine, engineVersion, ...names] as const,
  kmsKeys: [...PICKERS, 'kms-keys'] as const,
  certificates: [...PICKERS, 'certificates'] as const,
  storageOptions: (engine: string, engineVersion: string, instanceClass: string) =>
    [...PICKERS, 'storage-options', engine, engineVersion, instanceClass] as const,
  validModifications: (id: string) => [...rdsKeys.dbInstance(id), 'valid-modifications'] as const,
  instanceSnapshot: (id: string) =>
    [...rdsKeys.resource('snapshots', id), 'restore-source'] as const,
  clusterSnapshot: (id: string) =>
    [...rdsKeys.resource('cluster-snapshots', id), 'restore-source'] as const,
};

// The catalog-like pickers change only when another page creates a group or a key
const PICKER_STALE_TIME_MS = 30 * 1000;
const CATALOG_STALE_TIME_MS = 5 * 60 * 1000;

export function useSubnetGroupOptions(): UseQueryResult<SubnetGroupOption[], ApiError> {
  return useQuery<SubnetGroupOption[], ApiError>({
    queryKey: createKeys.subnetGroups,
    queryFn: createApi.listSubnetGroups,
    staleTime: PICKER_STALE_TIME_MS,
  });
}

export function useParameterGroupOptions(
  family: string | null | undefined,
): UseQueryResult<ParameterGroupOption[], ApiError> {
  return useQuery<ParameterGroupOption[], ApiError>({
    queryKey: createKeys.parameterGroups(family ?? ''),
    queryFn: () => createApi.listParameterGroups(family ?? ''),
    enabled: Boolean(family),
    staleTime: PICKER_STALE_TIME_MS,
  });
}

export function useClusterParameterGroupOptions(
  family: string | null | undefined,
): UseQueryResult<ParameterGroupOption[], ApiError> {
  return useQuery<ParameterGroupOption[], ApiError>({
    queryKey: createKeys.clusterParameterGroups(family ?? ''),
    queryFn: () => createApi.listClusterParameterGroups(family ?? ''),
    enabled: Boolean(family),
    staleTime: PICKER_STALE_TIME_MS,
  });
}

export function useOptionGroupOptions(
  engine: ServedEngine,
  majorVersion: string | null | undefined,
): UseQueryResult<OptionGroupOption[], ApiError> {
  return useQuery<OptionGroupOption[], ApiError>({
    queryKey: createKeys.optionGroups(engine, majorVersion ?? ''),
    queryFn: () => createApi.listOptionGroups(engine, majorVersion ?? ''),
    enabled: Boolean(majorVersion) && !engine.startsWith('aurora'),
    staleTime: PICKER_STALE_TIME_MS,
  });
}

export function useKmsKeyOptions(): UseQueryResult<KmsKeyOption[], ApiError> {
  return useQuery<KmsKeyOption[], ApiError>({
    queryKey: createKeys.kmsKeys,
    queryFn: createApi.listKmsKeys,
    staleTime: PICKER_STALE_TIME_MS,
  });
}

export function useCertificateOptions(): UseQueryResult<CertificateOption[], ApiError> {
  return useQuery<CertificateOption[], ApiError>({
    queryKey: createKeys.certificates,
    queryFn: createApi.listCertificates,
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

export function useStorageOptions(
  engine: ServedEngine,
  engineVersion: string,
  instanceClass: string,
): UseQueryResult<StorageOption[], ApiError> {
  return useQuery<StorageOption[], ApiError>({
    queryKey: createKeys.storageOptions(engine, engineVersion, instanceClass),
    queryFn: () => createApi.listStorageOptions(engine, engineVersion, instanceClass),
    enabled: engineVersion !== '' && instanceClass !== '',
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

export function useValidModifications(id: string): UseQueryResult<ValidStorage[], ApiError> {
  return useQuery<ValidStorage[], ApiError>({
    queryKey: createKeys.validModifications(id),
    queryFn: () => createApi.listValidModifications(id),
  });
}

export function useInstanceSnapshotSource(
  id: string,
): UseQueryResult<InstanceSnapshotSource, ApiError> {
  return useQuery<InstanceSnapshotSource, ApiError>({
    queryKey: createKeys.instanceSnapshot(id),
    queryFn: () => createApi.getInstanceSnapshot(id),
  });
}

export function useClusterSnapshotSource(
  id: string,
): UseQueryResult<ClusterSnapshotSource, ApiError> {
  return useQuery<ClusterSnapshotSource, ApiError>({
    queryKey: createKeys.clusterSnapshot(id),
    queryFn: () => createApi.getClusterSnapshot(id),
  });
}

const DATABASE_LISTS = [rdsKeys.dbInstances, rdsKeys.dbClusters] as const;

export function useCreateDbInstance(): UseMutationResult<
  DbInstance,
  ApiError,
  CreateInstanceRequest
> {
  return useRdsMutation(createApi.createDbInstance, () => DATABASE_LISTS);
}

export function useCreateDbCluster(): UseMutationResult<
  ClusterWithInstances,
  ApiError,
  CreateClusterRequest
> {
  return useRdsMutation(createApi.createDbCluster, () => DATABASE_LISTS);
}

export function useModifyDbInstance(): UseMutationResult<
  DbInstance,
  ApiError,
  { id: string; request: ModifyInstanceRequest }
> {
  return useRdsMutation(
    ({ id, request }) => createApi.modifyDbInstance(id, request),
    () => DATABASE_LISTS,
  );
}

export function useModifyDbCluster(): UseMutationResult<
  DbCluster,
  ApiError,
  { id: string; request: ModifyClusterRequest }
> {
  return useRdsMutation(
    ({ id, request }) => createApi.modifyDbCluster(id, request),
    () => DATABASE_LISTS,
  );
}

export function useCreateReadReplica(): UseMutationResult<
  DbInstance,
  ApiError,
  { sourceId: string; request: ReadReplicaRequest }
> {
  return useRdsMutation(
    ({ sourceId, request }) => createApi.createReadReplica(sourceId, request),
    () => DATABASE_LISTS,
  );
}

export function useRestoreInstanceToPointInTime(): UseMutationResult<
  DbInstance,
  ApiError,
  { sourceId: string; request: RestoreInstanceRequest }
> {
  return useRdsMutation(
    ({ sourceId, request }) => createApi.restoreInstanceToPointInTime(sourceId, request),
    () => DATABASE_LISTS,
  );
}

export function useRestoreClusterToPointInTime(): UseMutationResult<
  ClusterWithInstances,
  ApiError,
  { sourceId: string; request: RestoreClusterRequest }
> {
  return useRdsMutation(
    ({ sourceId, request }) => createApi.restoreClusterToPointInTime(sourceId, request),
    () => DATABASE_LISTS,
  );
}

export function useRestoreInstanceFromSnapshot(): UseMutationResult<
  DbInstance,
  ApiError,
  { snapshotId: string; request: RestoreInstanceRequest }
> {
  return useRdsMutation(
    ({ snapshotId, request }) => createApi.restoreInstanceFromSnapshot(snapshotId, request),
    () => DATABASE_LISTS,
  );
}

export function useRestoreClusterFromSnapshot(): UseMutationResult<
  ClusterWithInstances,
  ApiError,
  { snapshotId: string; request: RestoreClusterRequest }
> {
  return useRdsMutation(
    ({ snapshotId, request }) => createApi.restoreClusterFromSnapshot(snapshotId, request),
    () => DATABASE_LISTS,
  );
}

export function useMigrateSnapshot(): UseMutationResult<
  ClusterWithInstances,
  ApiError,
  { snapshotId: string; request: MigrateSnapshotRequest }
> {
  return useRdsMutation(
    ({ snapshotId, request }) => createApi.migrateSnapshot(snapshotId, request),
    () => DATABASE_LISTS,
  );
}
