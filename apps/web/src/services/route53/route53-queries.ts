import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { refreshAfterDelete } from '../../api/remove-queries-once-unused';
import { route53Api, type Tags } from './route53-api';
import type {
  AliasTargetKind,
  AliasTargetOption,
  AwsLocations,
  CidrCollection,
  CreateHostedZoneInput,
  DnsRecord,
  GeoLocation,
  HealthCheck,
  HostedZone,
  HostedZoneDetail,
  HostedZoneSettings,
  NewRecord,
  RecordInput,
  TaggedResourceType,
  TestAnswer,
  TestQuery,
} from './route53-types';

const CHANGING_POLL_MS = 1500;

/** Whether accelerated recovery is on its way to another state, such as ENABLING. */
export function isRecoveryChanging(status: string | undefined): boolean {
  return status !== undefined && /^(EN|DIS)ABLING/.test(status);
}

export const route53Keys = {
  /** Prefix of every query that a change of a zone or of its records can make old. */
  hostedZones: ['route53', 'hosted-zones'] as const,
  hostedZoneList: ['route53', 'hosted-zones', 'list'] as const,
  hostedZone: (zoneId: string) => ['route53', 'hosted-zones', 'detail', zoneId] as const,
  /** The zone with its tags, for the edit page. */
  editableZone: (zoneId: string) => ['route53', 'hosted-zones', 'detail', zoneId, 'edit'] as const,
  records: (zoneId: string) => ['route53', 'hosted-zones', 'detail', zoneId, 'records'] as const,
  tags: (resourceType: TaggedResourceType, resourceId: string) =>
    ['route53', 'tags', resourceType, resourceId] as const,
  geoLocations: ['route53', 'geo-locations'] as const,
  awsLocations: ['route53', 'aws-locations'] as const,
  aliasTargets: (kind: AliasTargetKind) => ['route53', 'alias-targets', kind] as const,
  healthChecks: ['route53', 'health-checks'] as const,
  cidrCollections: ['route53', 'cidr-collections'] as const,
};

/** Zones, their records and the count on the dashboard. */
export async function invalidateZones(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: route53Keys.hostedZones }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useHostedZones(): UseQueryResult<HostedZone[], ApiError> {
  return useQuery<HostedZone[], ApiError>({
    queryKey: route53Keys.hostedZoneList,
    queryFn: route53Api.listHostedZones,
  });
}

export function useHostedZone(zoneId: string): UseQueryResult<HostedZoneDetail, ApiError> {
  return useQuery<HostedZoneDetail, ApiError>({
    queryKey: route53Keys.hostedZone(zoneId),
    queryFn: () => route53Api.getHostedZone(zoneId),
    enabled: zoneId !== '',
    refetchInterval: ({ state }) =>
      isRecoveryChanging(state.data?.acceleratedRecovery.status) && CHANGING_POLL_MS,
  });
}

export interface EditableZone {
  zone: HostedZoneDetail;
  tags: Tags;
}

export function useEditableZone(zoneId: string): UseQueryResult<EditableZone, ApiError> {
  return useQuery<EditableZone, ApiError>({
    queryKey: route53Keys.editableZone(zoneId),
    queryFn: async () => {
      const [zone, tags] = await Promise.all([
        route53Api.getHostedZone(zoneId),
        route53Api.getTags('hostedzone', zoneId),
      ]);
      return { zone, tags };
    },
  });
}

export function useCreateHostedZone(): UseMutationResult<
  HostedZoneDetail,
  ApiError,
  CreateHostedZoneInput
> {
  const queryClient = useQueryClient();
  return useMutation<HostedZoneDetail, ApiError, CreateHostedZoneInput>({
    mutationFn: route53Api.createHostedZone,
    // Also after a failure: a hosted zone that couldn't be taken back is there
    onSettled: () => invalidateZones(queryClient),
  });
}

interface UpdateZoneVariables {
  settings: HostedZoneSettings;
  loaded: HostedZoneSettings;
}

export function useUpdateHostedZone(
  zoneId: string,
): UseMutationResult<void, ApiError, UpdateZoneVariables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, UpdateZoneVariables>({
    mutationFn: ({ settings, loaded }) => route53Api.updateHostedZone(zoneId, settings, loaded),
    // Also after a failure: the form then offers to save over the new state
    onSettled: () =>
      Promise.all([
        invalidateZones(queryClient),
        queryClient.invalidateQueries({ queryKey: route53Keys.tags('hostedzone', zoneId) }),
      ]),
  });
}

export function useDeleteHostedZone(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: route53Api.deleteHostedZone,
    onSuccess: (_result, zoneId) =>
      refreshAfterDelete(queryClient, route53Keys.hostedZone(zoneId), [
        route53Keys.hostedZones,
        queryKeys.services,
      ]),
  });
}

export function useTags(
  resourceType: TaggedResourceType,
  resourceId: string,
): UseQueryResult<Tags, ApiError> {
  return useQuery<Tags, ApiError>({
    queryKey: route53Keys.tags(resourceType, resourceId),
    queryFn: () => route53Api.getTags(resourceType, resourceId),
  });
}

export function useSaveTags(
  resourceType: TaggedResourceType,
  resourceId: string,
): UseMutationResult<void, ApiError, { tags: Tags; loaded: Tags }> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, { tags: Tags; loaded: Tags }>({
    mutationFn: ({ tags, loaded }) => route53Api.saveTags(resourceType, resourceId, tags, loaded),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: route53Keys.tags(resourceType, resourceId) }),
        // The tag "Name" is the name of a health check
        queryClient.invalidateQueries({ queryKey: route53Keys.healthChecks }),
      ]),
  });
}

export function useRecords(zoneId: string): UseQueryResult<DnsRecord[], ApiError> {
  return useQuery<DnsRecord[], ApiError>({
    queryKey: route53Keys.records(zoneId),
    queryFn: () => route53Api.listRecords(zoneId),
  });
}

export function useCreateRecords(
  zoneId: string,
): UseMutationResult<{ recordCount: number }, ApiError, NewRecord[]> {
  const queryClient = useQueryClient();
  return useMutation<{ recordCount: number }, ApiError, NewRecord[]>({
    mutationFn: (records) => route53Api.createRecords(zoneId, records),
    // Also after a failure: records that couldn't be taken back are there
    onSettled: () => invalidateZones(queryClient),
  });
}

interface UpdateRecordVariables {
  loaded: DnsRecord;
  record: RecordInput;
}

export function useUpdateRecord(
  zoneId: string,
): UseMutationResult<void, ApiError, UpdateRecordVariables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, UpdateRecordVariables>({
    mutationFn: ({ loaded, record }) => route53Api.updateRecord(zoneId, loaded, record),
    onSettled: () => invalidateZones(queryClient),
  });
}

export function useDeleteRecords(zoneId: string): UseMutationResult<void, ApiError, DnsRecord[]> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, DnsRecord[]>({
    mutationFn: (records) => route53Api.deleteRecords(zoneId, records),
    onSettled: () => invalidateZones(queryClient),
  });
}

/** A mutation, as every click on "Get response" asks again. */
export function useTestRecord(zoneId: string): UseMutationResult<TestAnswer, ApiError, TestQuery> {
  return useMutation<TestAnswer, ApiError, TestQuery>({
    mutationFn: (query) => route53Api.testRecord(zoneId, query),
  });
}

export function useGeoLocations(): UseQueryResult<GeoLocation[], ApiError> {
  return useQuery<GeoLocation[], ApiError>({
    queryKey: route53Keys.geoLocations,
    queryFn: route53Api.listGeoLocations,
    staleTime: Infinity,
  });
}

export function useAwsLocations(): UseQueryResult<AwsLocations, ApiError> {
  return useQuery<AwsLocations, ApiError>({
    queryKey: route53Keys.awsLocations,
    queryFn: route53Api.getAwsLocations,
    staleTime: Infinity,
  });
}

export function useAliasTargets(
  kind: AliasTargetKind,
): UseQueryResult<AliasTargetOption[], ApiError> {
  return useQuery<AliasTargetOption[], ApiError>({
    queryKey: route53Keys.aliasTargets(kind),
    queryFn: () => route53Api.listAliasTargets(kind),
  });
}

export function useHealthChecks(
  refetchInterval: number | false = false,
): UseQueryResult<HealthCheck[], ApiError> {
  return useQuery<HealthCheck[], ApiError>({
    queryKey: route53Keys.healthChecks,
    queryFn: route53Api.listHealthChecks,
    refetchInterval,
  });
}

export function useCidrCollections(): UseQueryResult<CidrCollection[], ApiError> {
  return useQuery<CidrCollection[], ApiError>({
    queryKey: route53Keys.cidrCollections,
    queryFn: route53Api.listCidrCollections,
  });
}
