import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath } from '../lambda-api';
import { lambdaQueryKeys } from '../lambda-queries';

export interface RolePolicy {
  name: string;
  type: 'managed' | 'inline';
  document: string;
}

export interface RoleStatement {
  policyName: string;
  policyType: RolePolicy['type'];
  statementIndex: number;
  effect: string;
  actions: string[];
  resources: string[];
}

export interface ExecutionRole {
  roleName: string;
  roleArn: string;
  trustPolicy: string;
  policies: RolePolicy[];
  statements: RoleStatement[];
}

export function useExecutionRole(functionName: string): UseQueryResult<ExecutionRole, ApiError> {
  return useQuery<ExecutionRole, ApiError>({
    queryKey: [...lambdaQueryKeys.functionScope(functionName), 'execution-role'],
    queryFn: async () =>
      (
        await request<{ executionRole: ExecutionRole }>(
          `${functionApiPath(functionName)}/execution-role`,
        )
      ).executionRole,
    // A deleted role is a lasting state, not a hiccup
    retry: false,
  });
}
