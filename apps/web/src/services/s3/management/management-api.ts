import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { bucketApiPath } from '../s3-api';
import { s3QueryKeys } from '../s3-queries';
import type {
  BucketManagement,
  InventoryConfiguration,
  LifecycleRule,
  LifecycleRuleInput,
  SaveReplicationRuleInput,
  TransitionMinimumSize,
} from './management-types';

/** The rules S3 keeps in one document per bucket, so several are deleted with one request. */
export type RuleKind = 'lifecycle-rules' | 'replication-rules';

function rulesPath(bucketName: string, kind: RuleKind): string {
  return `${bucketApiPath(bucketName)}/${kind}`;
}

function rulePath(bucketName: string, kind: RuleKind, name: string): string {
  return `${rulesPath(bucketName, kind)}/${encodeURIComponent(name)}`;
}

/** Creates a rule, or replaces the one named previousName. */
async function saveRule(
  bucketName: string,
  kind: RuleKind,
  body: object,
  previousName: string | undefined,
): Promise<void> {
  if (previousName === undefined) {
    await request(rulesPath(bucketName, kind), { method: 'POST', body });
  } else {
    await request<void>(rulePath(bucketName, kind, previousName), { method: 'PUT', body });
  }
}

export const managementApi = {
  saveLifecycleRule: (
    bucketName: string,
    rule: LifecycleRuleInput,
    previousName: string | undefined,
    loaded: LifecycleRule | null,
  ) =>
    saveRule(
      bucketName,
      'lifecycle-rules',
      previousName === undefined ? rule : { ...rule, loaded },
      previousName,
    ),

  saveReplicationRule: (
    bucketName: string,
    input: SaveReplicationRuleInput,
    previousName: string | undefined,
  ) => saveRule(bucketName, 'replication-rules', input, previousName),

  /** One after the other: each change rewrites the bucket's whole list of rules. */
  setRulesEnabled: async (
    bucketName: string,
    kind: RuleKind,
    names: string[],
    enabled: boolean,
  ): Promise<void> => {
    for (const name of names) {
      await request<void>(`${rulePath(bucketName, kind, name)}/status`, {
        method: 'PUT',
        body: { enabled },
      });
    }
  },

  deleteRules: (bucketName: string, kind: RuleKind, names: string[]) =>
    request<void>(rulesPath(bucketName, kind), { method: 'DELETE', body: { names } }),

  putTransitionMinimumSize: (bucketName: string, transitionMinimumSize: TransitionMinimumSize) =>
    request<void>(`${bucketApiPath(bucketName)}/transition-minimum-size`, {
      method: 'PUT',
      body: { transitionMinimumSize },
    }),

  /** Loaded is the configuration as the page last read it, null for a new one. */
  putInventoryConfiguration: (
    bucketName: string,
    configuration: InventoryConfiguration,
    loaded: InventoryConfiguration | null,
  ) =>
    request<void>(`${bucketApiPath(bucketName)}/inventory-configurations`, {
      method: 'PUT',
      body: { ...configuration, loaded },
    }),

  deleteInventoryConfigurations: async (bucketName: string, names: string[]): Promise<void> => {
    await Promise.all(
      names.map((name) =>
        request<void>(
          `${bucketApiPath(bucketName)}/inventory-configurations/${encodeURIComponent(name)}`,
          { method: 'DELETE' },
        ),
      ),
    );
  },
};

export function useBucketManagement(
  bucketName: string,
): UseQueryResult<BucketManagement, ApiError> {
  return useQuery<BucketManagement, ApiError>({
    queryKey: [...s3QueryKeys.bucket(bucketName), 'management'],
    queryFn: () => request<BucketManagement>(`${bucketApiPath(bucketName)}/management`),
  });
}
