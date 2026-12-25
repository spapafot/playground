import { cognitoApiUrls, TEST_POOL_ID } from '../cognito-test-data';
import type { UserPoolReplica } from './replicas-types';

/** URLs of the replicas, with the /api prefix the fetch stub sees. */
export const replicasApiUrls = {
  replicas: (poolId: string = TEST_POOL_ID) => `${cognitoApiUrls.userPool(poolId)}/replicas`,
  replica: (regionName: string, poolId: string = TEST_POOL_ID) =>
    `${cognitoApiUrls.userPool(poolId)}/replicas/${regionName}`,
};

/** The primary replica, which every pool has; overrides make it a secondary one. */
export function createReplica(overrides: Partial<UserPoolReplica> = {}): UserPoolReplica {
  const regionName = overrides.regionName ?? 'us-east-1';
  return {
    regionName,
    status: 'ACTIVE',
    role: 'PRIMARY',
    userPoolArn: `arn:aws:cognito-idp:${regionName}:000000000000:userpool/${TEST_POOL_ID}`,
    ...overrides,
  };
}
