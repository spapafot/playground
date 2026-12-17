import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath } from '../lambda-api';
import { lambdaQueryKeys } from '../lambda-queries';
import { useFunctionMutation } from '../use-function-mutation';

export interface Database {
  kind: 'instance' | 'cluster';
  identifier: string;
  engine: string;
  status: string;
  endpoint: string | null;
  port: number | null;
  securityGroupIds: string[];
}

export type DatabaseKey = Pick<Database, 'kind' | 'identifier'>;

/** Every database a function could connect to. */
export function useDatabaseOptions(): UseQueryResult<Database[], ApiError> {
  return useQuery<Database[], ApiError>({
    queryKey: [...lambdaQueryKeys.all, 'rds-databases'],
    queryFn: async () =>
      (await request<{ databases: Database[] }>('/lambda/rds-databases')).databases,
  });
}

export function useConnectedDatabases(functionName: string): UseQueryResult<Database[], ApiError> {
  return useQuery<Database[], ApiError>({
    queryKey: [...lambdaQueryKeys.functionScope(functionName), 'rds-databases'],
    queryFn: async () =>
      (await request<{ databases: Database[] }>(`${functionApiPath(functionName)}/rds-databases`))
        .databases,
  });
}

export function useConnectDatabase(
  functionName: string,
): UseMutationResult<unknown, ApiError, DatabaseKey> {
  return useFunctionMutation(functionName, (database: DatabaseKey) =>
    request<unknown>(`${functionApiPath(functionName)}/rds-databases`, {
      method: 'POST',
      body: database,
    }),
  );
}
