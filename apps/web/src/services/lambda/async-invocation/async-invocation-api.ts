import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath } from '../lambda-api';
import { lambdaQueryKeys } from '../lambda-queries';
import { useFunctionMutation } from '../use-function-mutation';

export interface AsyncInvocation {
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  onSuccessArn: string | null;
  onFailureArn: string | null;
  deadLetterArn: string | null;
}

export type AsyncInvocationInput = Pick<
  AsyncInvocation,
  'maximumRetryAttempts' | 'maximumEventAgeInSeconds' | 'deadLetterArn'
>;

export type DestinationCondition = 'OnSuccess' | 'OnFailure';

export interface DestinationKey {
  condition: DestinationCondition;
  /** Null for asynchronous invocations. */
  eventSourceMappingUuid: string | null;
}

export interface FunctionDestination extends DestinationKey {
  destinationArn: string;
  eventSourceArn: string | null;
}

export interface DestinationInput extends DestinationKey {
  destinationArn: string;
  addRequiredPermissions: boolean;
}

export function useAsyncInvocation(
  functionName: string,
): UseQueryResult<AsyncInvocation, ApiError> {
  return useQuery<AsyncInvocation, ApiError>({
    queryKey: [...lambdaQueryKeys.functionScope(functionName), 'async-invocation'],
    queryFn: async () =>
      (
        await request<{ asyncInvocation: AsyncInvocation }>(
          `${functionApiPath(functionName)}/async-invocation`,
        )
      ).asyncInvocation,
  });
}

export function useUpdateAsyncInvocation(
  functionName: string,
): UseMutationResult<unknown, ApiError, AsyncInvocationInput> {
  return useFunctionMutation(functionName, (input: AsyncInvocationInput) =>
    request<unknown>(`${functionApiPath(functionName)}/async-invocation`, {
      method: 'PUT',
      body: input,
    }),
  );
}

export function useDestinations(
  functionName: string,
): UseQueryResult<FunctionDestination[], ApiError> {
  return useQuery<FunctionDestination[], ApiError>({
    queryKey: [...lambdaQueryKeys.functionScope(functionName), 'destinations'],
    queryFn: async () =>
      (
        await request<{ destinations: FunctionDestination[] }>(
          `${functionApiPath(functionName)}/destinations`,
        )
      ).destinations,
  });
}

export function usePutDestination(
  functionName: string,
): UseMutationResult<void, ApiError, DestinationInput> {
  return useFunctionMutation(functionName, (input: DestinationInput) =>
    request<void>(`${functionApiPath(functionName)}/destinations`, { method: 'PUT', body: input }),
  );
}

export function useDeleteDestination(
  functionName: string,
): UseMutationResult<void, ApiError, DestinationKey> {
  return useFunctionMutation(functionName, (key: DestinationKey) =>
    request<void>(`${functionApiPath(functionName)}/destinations`, { method: 'DELETE', body: key }),
  );
}
