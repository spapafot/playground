import {
  type InfiniteData,
  useInfiniteQuery,
  type UseInfiniteQueryResult,
  useQuery,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { applicationsApi } from '../applications/applications-api';
import { applicationsKeys } from '../applications/applications-queries';
import type { AppClientSummary } from '../applications/applications-types';
import { cognitoKeys, isUserPoolId, useCognitoMutation } from '../cognito-queries';
import type {
  AppIdChanges,
  ClaimMapping,
  CreateIdentityPoolInput,
  GuestAccessInput,
  IdentitiesPage,
  IdentityDetail,
  IdentityPoolDetail,
  IdentityPoolSummary,
  ProviderInput,
  RoleChoice,
  RoleMapping,
  RoleOption,
} from './identity-pool-types';
import { identityPoolsApi } from './identity-pools-api';

export const identityPoolKeys = {
  all: [...cognitoKeys.all, 'identity-pools'] as const,
  pool: (id: string) => [...cognitoKeys.all, 'identity-pools', id] as const,
  identities: (id: string) => [...cognitoKeys.all, 'identity-pools', id, 'identities'] as const,
  identity: (id: string, identityId: string) =>
    [...cognitoKeys.all, 'identity-pools', id, 'identities', identityId] as const,
  roles: [...cognitoKeys.all, 'identity-pool-roles'] as const,
};

/** "<region>:<uuid>", the API's own rule; anything else cannot be an identity pool. */
const IDENTITY_POOL_ID_PATTERN = /^[\w-]+:[0-9a-f-]+$/;

export function isIdentityPoolId(id: string): boolean {
  return IDENTITY_POOL_ID_PATTERN.test(id);
}

export function useIdentityPools(): UseQueryResult<IdentityPoolSummary[], ApiError> {
  return useQuery<IdentityPoolSummary[], ApiError>({
    queryKey: identityPoolKeys.all,
    queryFn: identityPoolsApi.list,
  });
}

export function useIdentityPool(id: string): UseQueryResult<IdentityPoolDetail, ApiError> {
  return useQuery<IdentityPoolDetail, ApiError>({
    queryKey: identityPoolKeys.pool(id),
    queryFn: () => identityPoolsApi.get(id),
    // An ID that cannot be a pool would only earn a 400; the page shows "not found" instead
    enabled: isIdentityPoolId(id),
  });
}

export function useIdentities(
  id: string,
): UseInfiniteQueryResult<InfiniteData<IdentitiesPage>, ApiError> {
  return useInfiniteQuery<
    IdentitiesPage,
    ApiError,
    InfiniteData<IdentitiesPage>,
    readonly string[],
    string | null
  >({
    queryKey: identityPoolKeys.identities(id),
    queryFn: ({ pageParam }) => identityPoolsApi.listIdentities(id, pageParam),
    initialPageParam: null,
    getNextPageParam: (page) => page.nextToken,
  });
}

export function useIdentity(
  id: string,
  identityId: string,
): UseQueryResult<IdentityDetail, ApiError> {
  return useQuery<IdentityDetail, ApiError>({
    queryKey: identityPoolKeys.identity(id, identityId),
    queryFn: () => identityPoolsApi.getIdentity(id, identityId),
  });
}

export function useRoleOptions(): UseQueryResult<RoleOption[], ApiError> {
  return useQuery<RoleOption[], ApiError>({
    queryKey: identityPoolKeys.roles,
    queryFn: identityPoolsApi.listRoles,
  });
}

/** The app clients of a user pool that the user is still choosing. */
export function useAppClientOptions(poolId: string): UseQueryResult<AppClientSummary[], ApiError> {
  return useQuery<AppClientSummary[], ApiError>({
    queryKey: applicationsKeys.appClients(poolId),
    queryFn: () => applicationsApi.listAppClients(poolId),
    enabled: isUserPoolId(poolId),
  });
}

/** Every save can make a role or change a mapping, so it refreshes the pool and the role lists. */
function useIdentityPoolMutation<Result, Variables>(
  mutationFn: (variables: Variables) => Promise<Result>,
) {
  return useCognitoMutation<Result, Variables>(mutationFn, () => [
    identityPoolKeys.all,
    identityPoolKeys.roles,
  ]);
}

export function useCreateIdentityPool() {
  return useIdentityPoolMutation<IdentityPoolSummary, CreateIdentityPoolInput>(
    identityPoolsApi.create,
  );
}

export function useDeleteIdentityPool() {
  return useCognitoMutation<void, string>(
    identityPoolsApi.delete,
    () => [identityPoolKeys.all],
    (id) => [identityPoolKeys.pool(id)],
  );
}

export function useUpdateIdentityPool(id: string) {
  return useIdentityPoolMutation<void, { name?: string; allowClassicFlow?: boolean }>((changes) =>
    identityPoolsApi.update(id, changes),
  );
}

export function useSetIdentityPoolTags(id: string) {
  return useIdentityPoolMutation<
    void,
    { tags: Record<string, string>; loaded: Record<string, string> }
  >(({ tags, loaded }) => identityPoolsApi.setTags(id, tags, loaded));
}

export function useSetAuthenticatedRole(id: string) {
  return useIdentityPoolMutation<void, RoleChoice>((role) =>
    identityPoolsApi.setAuthenticatedRole(id, role),
  );
}

export function useSetGuestAccess(id: string) {
  return useIdentityPoolMutation<void, GuestAccessInput>((input) =>
    identityPoolsApi.setGuestAccess(id, input),
  );
}

export function useAddProvider(id: string) {
  return useIdentityPoolMutation<string, ProviderInput>((input) =>
    identityPoolsApi.addProvider(id, input),
  );
}

export function useUpdateAppId(id: string, key: string) {
  return useIdentityPoolMutation<void, AppIdChanges>((changes) =>
    identityPoolsApi.updateAppId(id, key, changes),
  );
}

export function useDeleteProvider(id: string) {
  return useIdentityPoolMutation<void, string>((key) => identityPoolsApi.deleteProvider(id, key));
}

export function useSetRoleMapping(id: string, key: string) {
  return useIdentityPoolMutation<
    void,
    { roleMapping: RoleMapping | null; loaded: RoleMapping | null }
  >(({ roleMapping, loaded }) => identityPoolsApi.setRoleMapping(id, key, roleMapping, loaded));
}

export function useSetClaimMapping(id: string, key: string) {
  return useIdentityPoolMutation<void, { claimMapping: ClaimMapping; loaded: ClaimMapping }>(
    ({ claimMapping, loaded }) => identityPoolsApi.setClaimMapping(id, key, claimMapping, loaded),
  );
}

export function useDeleteIdentities(id: string) {
  return useCognitoMutation<string[], string[]>(
    (identityIds) => identityPoolsApi.deleteIdentities(id, identityIds),
    () => [identityPoolKeys.identities(id)],
    (identityIds) => identityIds.map((identityId) => identityPoolKeys.identity(id, identityId)),
  );
}
