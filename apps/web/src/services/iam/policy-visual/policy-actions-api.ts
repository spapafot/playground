import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';

export type AccessLevel = 'List' | 'Read' | 'Write' | 'Permissions' | 'Tagging';

export interface PolicyAction {
  name: string;
  accessLevel: AccessLevel;
}

export interface PolicyService {
  /** The IAM service prefix, as in "sqs:SendMessage". */
  prefix: string;
  name: string;
  actions: PolicyAction[];
}

/** The console's order and names of the access levels. */
export const ACCESS_LEVEL_LABELS: Record<AccessLevel, string> = {
  List: 'List',
  Read: 'Read',
  Write: 'Write',
  Permissions: 'Permissions management',
  Tagging: 'Tagging',
};
export const ACCESS_LEVELS = Object.keys(ACCESS_LEVEL_LABELS) as AccessLevel[];

export async function getPolicyActionCatalog(): Promise<PolicyService[]> {
  return (await request<{ services: PolicyService[] }>('/iam/policy-actions')).services;
}

/** The catalog only changes with the API's SDK versions, so it is loaded once per page load. */
export function usePolicyActionCatalog(): UseQueryResult<PolicyService[], ApiError> {
  return useQuery<PolicyService[], ApiError>({
    queryKey: ['iam', 'policy-actions'],
    queryFn: getPolicyActionCatalog,
    staleTime: Infinity,
  });
}
