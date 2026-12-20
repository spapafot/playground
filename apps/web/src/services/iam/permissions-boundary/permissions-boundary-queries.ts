import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { iamQueryKeys, runEach, useIamMutation, type BatchResult } from '../iam-queries';
import type { PolicyEntity } from '../iam-types';
import { permissionsBoundaryApi, type BoundedPrincipalKind } from './permissions-boundary-api';

export interface BoundedEntityRef {
  kind: BoundedPrincipalKind;
  name: string;
}

export function useBoundedEntities(policyArn: string): UseQueryResult<PolicyEntity[], ApiError> {
  return useQuery<PolicyEntity[], ApiError>({
    queryKey: [...iamQueryKeys.policy(policyArn), 'bounded-entities'],
    queryFn: () => permissionsBoundaryApi.listBoundedEntities(policyArn),
  });
}

export function useSetPermissionsBoundary(kind: BoundedPrincipalKind, name: string) {
  return useIamMutation<void, string>((policyArn) =>
    permissionsBoundaryApi.set(kind, name, policyArn),
  );
}

export function useRemovePermissionsBoundary(kind: BoundedPrincipalKind, name: string) {
  return useIamMutation<void, void>(() => permissionsBoundaryApi.remove(kind, name));
}

/** Sets one policy as the boundary of several roles and users, reporting each failure. */
export function useSetBoundaryOfEntities(policyArn: string) {
  return useIamMutation<BatchResult<BoundedEntityRef>, BoundedEntityRef[]>((entities) =>
    runEach(entities, (entity) => permissionsBoundaryApi.set(entity.kind, entity.name, policyArn)),
  );
}

export function useRemoveBoundaryOfEntities() {
  return useIamMutation<BatchResult<BoundedEntityRef>, BoundedEntityRef[]>((entities) =>
    runEach(entities, (entity) => permissionsBoundaryApi.remove(entity.kind, entity.name)),
  );
}
