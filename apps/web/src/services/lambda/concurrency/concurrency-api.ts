import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath } from '../lambda-api';
import { lambdaQueryKeys } from '../lambda-queries';
import { useFunctionMutation } from '../use-function-mutation';

const PROVISIONING_REFRESH_MS = 2_000;
export const PROVISIONING_STATUS = 'IN_PROGRESS';

export type RecursiveLoop = 'Allow' | 'Terminate';

export interface ProvisionedConcurrency {
  /** The version number or alias name that keeps environments ready. */
  qualifier: string;
  requested: number;
  available: number;
  allocated: number;
  /** "IN_PROGRESS", "READY" or "FAILED". */
  status: string;
  statusReason: string | null;
  lastModified: string | null;
}

export interface FunctionConcurrency {
  /** Null when the function uses the account's unreserved concurrency. */
  reserved: number | null;
  unreservedAccount: number;
  accountLimit: number;
  recursiveLoop: RecursiveLoop;
  provisioned: ProvisionedConcurrency[];
}

export interface ProvisionedConcurrencyInput {
  qualifier: string;
  concurrentExecutions: number;
}

function provisionedPath(functionName: string, qualifier: string): string {
  return `${functionApiPath(functionName)}/provisioned-concurrency/${encodeURIComponent(qualifier)}`;
}

export function useConcurrency(
  functionName: string,
): UseQueryResult<FunctionConcurrency, ApiError> {
  return useQuery<FunctionConcurrency, ApiError>({
    queryKey: [...lambdaQueryKeys.functionScope(functionName), 'concurrency'],
    queryFn: async () =>
      (
        await request<{ concurrency: FunctionConcurrency }>(
          `${functionApiPath(functionName)}/concurrency`,
        )
      ).concurrency,
    // New provisioned concurrency takes a moment to become ready
    refetchInterval: ({ state }) =>
      state.data?.provisioned.some((item) => item.status === PROVISIONING_STATUS)
        ? PROVISIONING_REFRESH_MS
        : false,
  });
}

/** Null removes the reservation; 0 throttles the function. */
export function useSetReservedConcurrency(
  functionName: string,
): UseMutationResult<void, ApiError, number | null> {
  return useFunctionMutation(functionName, (reserved: number | null) =>
    request<void>(`${functionApiPath(functionName)}/concurrency`, {
      method: 'PUT',
      body: { reserved },
    }),
  );
}

export function useSetRecursiveLoop(
  functionName: string,
): UseMutationResult<void, ApiError, RecursiveLoop> {
  return useFunctionMutation(functionName, (recursiveLoop: RecursiveLoop) =>
    request<void>(`${functionApiPath(functionName)}/recursive-loop`, {
      method: 'PUT',
      body: { recursiveLoop },
    }),
  );
}

export function usePutProvisionedConcurrency(
  functionName: string,
): UseMutationResult<void, ApiError, ProvisionedConcurrencyInput> {
  return useFunctionMutation(
    functionName,
    ({ qualifier, concurrentExecutions }: ProvisionedConcurrencyInput) =>
      request<void>(provisionedPath(functionName, qualifier), {
        method: 'PUT',
        body: { concurrentExecutions },
      }),
  );
}

export function useDeleteProvisionedConcurrency(
  functionName: string,
): UseMutationResult<void, ApiError, string> {
  return useFunctionMutation(functionName, (qualifier: string) =>
    request<void>(provisionedPath(functionName, qualifier), { method: 'DELETE' }),
  );
}
