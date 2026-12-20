import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { vpcLinksApi } from './vpc-links-api';
import type {
  CreateHttpVpcLinkInput,
  CreateRestVpcLinkInput,
  HttpVpcLink,
  RestVpcLink,
  VpcLinkKind,
  VpcLinkNetwork,
} from './vpc-links-types';

/** A link stays PENDING for a moment after create, so the lists poll until it settles. */
const PENDING_POLL_MS = 2000;

export const vpcLinkKeys = {
  all: ['apigateway', 'vpc-links'] as const,
  list: (kind: VpcLinkKind) => ['apigateway', 'vpc-links', kind] as const,
  network: ['apigateway', 'vpc-links', 'network'] as const,
};

function pollWhilePending(links: { status: string | null }[] | undefined): number | false {
  return links?.some((link) => link.status === 'PENDING' || link.status === 'DELETING')
    ? PENDING_POLL_MS
    : false;
}

export function useRestVpcLinks(): UseQueryResult<RestVpcLink[], ApiError> {
  return useQuery<RestVpcLink[], ApiError>({
    queryKey: vpcLinkKeys.list('rest'),
    queryFn: vpcLinksApi.listRest,
    refetchInterval: (query) => pollWhilePending(query.state.data),
  });
}

export function useHttpVpcLinks(): UseQueryResult<HttpVpcLink[], ApiError> {
  return useQuery<HttpVpcLink[], ApiError>({
    queryKey: vpcLinkKeys.list('http'),
    queryFn: vpcLinksApi.listHttp,
    refetchInterval: (query) => pollWhilePending(query.state.data),
  });
}

export function useVpcLinkNetwork(): UseQueryResult<VpcLinkNetwork, ApiError> {
  return useQuery<VpcLinkNetwork, ApiError>({
    queryKey: vpcLinkKeys.network,
    queryFn: vpcLinksApi.getNetwork,
  });
}

function useInvalidateLinks(kind: VpcLinkKind) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: vpcLinkKeys.list(kind) });
}

export function useCreateRestVpcLink(): UseMutationResult<
  RestVpcLink,
  ApiError,
  CreateRestVpcLinkInput
> {
  const invalidate = useInvalidateLinks('rest');
  return useMutation<RestVpcLink, ApiError, CreateRestVpcLinkInput>({
    mutationFn: vpcLinksApi.createRest,
    onSuccess: invalidate,
  });
}

export function useCreateHttpVpcLink(): UseMutationResult<
  HttpVpcLink,
  ApiError,
  CreateHttpVpcLinkInput
> {
  const invalidate = useInvalidateLinks('http');
  return useMutation<HttpVpcLink, ApiError, CreateHttpVpcLinkInput>({
    mutationFn: vpcLinksApi.createHttp,
    onSuccess: invalidate,
  });
}

export function useUpdateVpcLink(
  kind: VpcLinkKind,
): UseMutationResult<unknown, ApiError, { id: string; name: string; description: string }> {
  const invalidate = useInvalidateLinks(kind);
  return useMutation<unknown, ApiError, { id: string; name: string; description: string }>({
    mutationFn: ({ id, name, description }) =>
      kind === 'rest'
        ? vpcLinksApi.updateRest(id, { name, description })
        : vpcLinksApi.updateHttp(id, { name }),
    onSuccess: invalidate,
  });
}

export function useDeleteVpcLink(kind: VpcLinkKind): UseMutationResult<void, ApiError, string> {
  const invalidate = useInvalidateLinks(kind);
  return useMutation<void, ApiError, string>({
    mutationFn: (vpcLinkId) => vpcLinksApi.remove(kind, vpcLinkId),
    onSuccess: invalidate,
  });
}
