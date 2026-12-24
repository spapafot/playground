import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { removeQueriesOnceUnused } from '../../../api/remove-queries-once-unused';
import type { SaveTagsInput } from '../apigateway-types';
import { clientCertificatesApi } from './client-certificates-api';
import type { ClientCertificate, ClientCertificateDetail } from './client-certificates-types';

export const clientCertificateKeys = {
  all: ['apigateway', 'client-certificates'] as const,
  detail: (certificateId: string) => ['apigateway', 'client-certificates', certificateId] as const,
};

export function useClientCertificates(): UseQueryResult<ClientCertificate[], ApiError> {
  return useQuery<ClientCertificate[], ApiError>({
    queryKey: clientCertificateKeys.all,
    queryFn: clientCertificatesApi.list,
  });
}

export function useClientCertificate(
  certificateId: string,
): UseQueryResult<ClientCertificateDetail, ApiError> {
  return useQuery<ClientCertificateDetail, ApiError>({
    queryKey: clientCertificateKeys.detail(certificateId),
    queryFn: () => clientCertificatesApi.get(certificateId),
  });
}

export function useGenerateClientCertificate(): UseMutationResult<
  ClientCertificateDetail,
  ApiError,
  string
> {
  const queryClient = useQueryClient();
  return useMutation<ClientCertificateDetail, ApiError, string>({
    mutationFn: clientCertificatesApi.generate,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: clientCertificateKeys.all, exact: true }),
  });
}

export function useUpdateClientCertificate(
  certificateId: string,
): UseMutationResult<ClientCertificateDetail, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<ClientCertificateDetail, ApiError, string>({
    mutationFn: (description) =>
      clientCertificatesApi.updateDescription(certificateId, description),
    onSuccess: async (certificate) => {
      queryClient.setQueryData(clientCertificateKeys.detail(certificateId), certificate);
      await queryClient.invalidateQueries({ queryKey: clientCertificateKeys.all, exact: true });
    },
  });
}

export function useDeleteClientCertificate(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: clientCertificatesApi.remove,
    onSuccess: async (_result, certificateId) => {
      removeQueriesOnceUnused(queryClient, clientCertificateKeys.detail(certificateId));
      await queryClient.invalidateQueries({ queryKey: clientCertificateKeys.all, exact: true });
    },
  });
}

export function useSetClientCertificateTags(
  certificateId: string,
): UseMutationResult<void, ApiError, SaveTagsInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, SaveTagsInput>({
    mutationFn: (input) => clientCertificatesApi.setTags(certificateId, input),
    // Also after a failure, which may have saved a part
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: clientCertificateKeys.detail(certificateId),
        exact: true,
      }),
  });
}
