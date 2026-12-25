import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { lambdaQueryKeys } from '../lambda-queries';
import type { Architecture, ExecutionRoleInput } from '../lambda-types';
import { useDeleteMutation } from '../use-delete-mutation';

export interface CapacityProvider {
  name: string;
  arn: string;
  state: string;
  subnetIds: string[];
  securityGroupIds: string[];
  operatorRoleArn: string;
  architecture: Architecture | null;
  /** Both lists are empty when Lambda chooses the instance types. */
  allowedInstanceTypes: string[];
  excludedInstanceTypes: string[];
  maxVCpuCount: number | null;
  /** Null when Lambda chooses the scaling policy. */
  targetCpuUtilization: number | null;
  kmsKeyArn: string | null;
  lastModified: string | null;
}

export interface CapacityProviderDetail extends CapacityProvider {
  functionVersions: { functionArn: string; state: string | null }[];
}

export interface CapacityProviderScaling {
  /** Left out, the capacity provider gets Lambda's default. */
  maxVCpuCount?: number;
  targetCpuUtilization: number | null;
}

/** What is left out stays as it is. */
export interface CapacityProviderScalingUpdate {
  /** Null goes back to Lambda's default. */
  maxVCpuCount?: number | null;
  targetCpuUtilization?: number | null;
}

export interface CreateCapacityProviderInput extends CapacityProviderScaling {
  name: string;
  subnetIds: string[];
  securityGroupIds: string[];
  operatorRole: ExecutionRoleInput;
  architecture: Architecture;
  allowedInstanceTypes: string[];
  excludedInstanceTypes: string[];
  kmsKeyArn?: string;
  tags: Record<string, string>;
}

const PROVIDERS_PATH = '/lambda/capacity-providers';
const PROVIDERS_KEY = [...lambdaQueryKeys.all, 'capacity-providers'];
const PENDING_REFETCH_MS = 2000;
const TRANSITIONAL_STATES = new Set(['Pending', 'Deleting']);

function providerPath(name: string): string {
  return `${PROVIDERS_PATH}/${encodeURIComponent(name)}`;
}

function isInTransition(provider: CapacityProvider | undefined): boolean {
  return provider !== undefined && TRANSITIONAL_STATES.has(provider.state);
}

export function useCapacityProviders(): UseQueryResult<CapacityProvider[], ApiError> {
  return useQuery<CapacityProvider[], ApiError>({
    queryKey: PROVIDERS_KEY,
    queryFn: async () =>
      (await request<{ capacityProviders: CapacityProvider[] }>(PROVIDERS_PATH)).capacityProviders,
    refetchInterval: ({ state }) => (state.data?.some(isInTransition) ? PENDING_REFETCH_MS : false),
  });
}

export function useCapacityProvider(
  name: string,
): UseQueryResult<CapacityProviderDetail, ApiError> {
  return useQuery<CapacityProviderDetail, ApiError>({
    queryKey: [...PROVIDERS_KEY, name],
    queryFn: async () =>
      (await request<{ capacityProvider: CapacityProviderDetail }>(providerPath(name)))
        .capacityProvider,
    refetchInterval: ({ state }) => (isInTransition(state.data) ? PENDING_REFETCH_MS : false),
  });
}

function useProviderMutation<Result, Input>(
  mutationFn: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Input>({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: PROVIDERS_KEY }),
  });
}

export function useCreateCapacityProvider(): UseMutationResult<
  unknown,
  ApiError,
  CreateCapacityProviderInput
> {
  return useProviderMutation((input: CreateCapacityProviderInput) =>
    request<unknown>(PROVIDERS_PATH, { method: 'POST', body: input }),
  );
}

export function useUpdateCapacityProvider(
  name: string,
): UseMutationResult<unknown, ApiError, CapacityProviderScalingUpdate> {
  return useProviderMutation((changes: CapacityProviderScalingUpdate) =>
    request<unknown>(providerPath(name), { method: 'PATCH', body: changes }),
  );
}

export function useDeleteCapacityProvider(): UseMutationResult<void, ApiError, string> {
  return useDeleteMutation<string>({
    mutationFn: (name) => request<void>(providerPath(name), { method: 'DELETE' }),
    detailKey: (name) => [...PROVIDERS_KEY, name],
    refreshes: [PROVIDERS_KEY],
  });
}
