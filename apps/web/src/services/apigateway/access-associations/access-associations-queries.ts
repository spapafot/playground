import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { accessAssociationsApi } from './access-associations-api';
import type {
  AccessAssociation,
  CreateAccessAssociationInput,
  ExecuteApiEndpoint,
} from './access-associations-types';

export const accessAssociationKeys = {
  all: ['apigateway', 'domain-name-access-associations'] as const,
  vpcEndpoints: ['apigateway', 'domain-name-access-associations', 'vpc-endpoints'] as const,
};

export function useAccessAssociations(): UseQueryResult<AccessAssociation[], ApiError> {
  return useQuery<AccessAssociation[], ApiError>({
    queryKey: accessAssociationKeys.all,
    queryFn: accessAssociationsApi.list,
  });
}

export function useExecuteApiEndpoints(): UseQueryResult<ExecuteApiEndpoint[], ApiError> {
  return useQuery<ExecuteApiEndpoint[], ApiError>({
    queryKey: accessAssociationKeys.vpcEndpoints,
    queryFn: accessAssociationsApi.listVpcEndpoints,
  });
}

export function useCreateAccessAssociation(): UseMutationResult<
  AccessAssociation,
  ApiError,
  CreateAccessAssociationInput
> {
  const queryClient = useQueryClient();
  return useMutation<AccessAssociation, ApiError, CreateAccessAssociationInput>({
    mutationFn: accessAssociationsApi.create,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: accessAssociationKeys.all, exact: true }),
  });
}

export function useDeleteAccessAssociation(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: accessAssociationsApi.remove,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: accessAssociationKeys.all, exact: true }),
  });
}
