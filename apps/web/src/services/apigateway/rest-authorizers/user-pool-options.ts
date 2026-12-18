import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../config';

export interface UserPoolOption {
  arn: string;
  id: string;
  name: string;
}

function userPoolArn(poolId: string): string {
  return `arn:aws:cognito-idp:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:userpool/${poolId}`;
}

async function listUserPoolOptions(): Promise<UserPoolOption[]> {
  const { userPools } = await request<{ userPools: { id: string; name: string }[] }>(
    '/cognito/user-pools',
  );
  return userPools.map((pool) => ({ arn: userPoolArn(pool.id), id: pool.id, name: pool.name }));
}

/** The Cognito user pools a Cognito authorizer can use. */
export function useUserPoolOptions(): UseQueryResult<UserPoolOption[], ApiError> {
  return useQuery<UserPoolOption[], ApiError>({
    queryKey: ['apigateway', 'cognito-user-pools'],
    queryFn: listUserPoolOptions,
    retry: false,
  });
}
