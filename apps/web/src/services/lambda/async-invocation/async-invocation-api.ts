import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath, qualifierQuery } from '../lambda-api';
import { lambdaQueryKeys } from '../lambda-queries';
import { useFunctionMutation } from '../use-function-mutation';

export interface AsyncInvocation {
  maximumRetryAttempts: number;
  maximumEventAgeInSeconds: number;
  onSuccessArn: string | null;
  onFailureArn: string | null;
  deadLetterArn: string | null;
}

/** Only what changed. */
export type AsyncInvocationInput = Partial<
  Pick<AsyncInvocation, 'maximumRetryAttempts' | 'maximumEventAgeInSeconds' | 'deadLetterArn'>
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

// The settings of a version or an alias live under ?qualifier=; undefined means the function's
function settingsPath(functionName: string, qualifier: string | undefined): string {
  return `${functionApiPath(functionName)}/async-invocation${qualifierQuery(qualifier)}`;
}

function destinationsPath(functionName: string, qualifier: string | undefined): string {
  return `${functionApiPath(functionName)}/destinations${qualifierQuery(qualifier)}`;
}

export function useAsyncInvocation(
  functionName: string,
  qualifier?: string,
): UseQueryResult<AsyncInvocation, ApiError> {
  return useQuery<AsyncInvocation, ApiError>({
    queryKey: [...lambdaQueryKeys.functionScope(functionName), 'async-invocation', qualifier ?? ''],
    queryFn: async () =>
      (await request<{ asyncInvocation: AsyncInvocation }>(settingsPath(functionName, qualifier)))
        .asyncInvocation,
  });
}

export function useUpdateAsyncInvocation(
  functionName: string,
  qualifier?: string,
): UseMutationResult<unknown, ApiError, AsyncInvocationInput> {
  return useFunctionMutation(functionName, (input: AsyncInvocationInput) =>
    request<unknown>(settingsPath(functionName, qualifier), { method: 'PUT', body: input }),
  );
}

export function useDestinations(
  functionName: string,
  qualifier?: string,
): UseQueryResult<FunctionDestination[], ApiError> {
  return useQuery<FunctionDestination[], ApiError>({
    queryKey: [...lambdaQueryKeys.functionScope(functionName), 'destinations', qualifier ?? ''],
    queryFn: async () =>
      (
        await request<{ destinations: FunctionDestination[] }>(
          destinationsPath(functionName, qualifier),
        )
      ).destinations,
  });
}

export function usePutDestination(
  functionName: string,
  qualifier?: string,
): UseMutationResult<void, ApiError, DestinationInput> {
  return useFunctionMutation(functionName, (input: DestinationInput) =>
    request<void>(destinationsPath(functionName, qualifier), { method: 'PUT', body: input }),
  );
}

export function useDeleteDestination(
  functionName: string,
  qualifier?: string,
): UseMutationResult<void, ApiError, DestinationKey> {
  return useFunctionMutation(functionName, (key: DestinationKey) =>
    request<void>(destinationsPath(functionName, qualifier), { method: 'DELETE', body: key }),
  );
}
