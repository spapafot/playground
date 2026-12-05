import { cognitoApiUrls, TEST_POOL_ID } from '../cognito-test-data';

/** URLs of the pools area, with the /api prefix the fetch stub sees. */
export const poolsApiUrls = {
  setup: `${cognitoApiUrls.userPools}/setup`,
  name: (poolId: string = TEST_POOL_ID) => `${cognitoApiUrls.userPool(poolId)}/name`,
  featurePlan: (poolId: string = TEST_POOL_ID) => `${cognitoApiUrls.userPool(poolId)}/feature-plan`,
  deletionProtection: (poolId: string = TEST_POOL_ID) =>
    `${cognitoApiUrls.userPool(poolId)}/deletion-protection`,
  tags: (poolId: string = TEST_POOL_ID) => `${cognitoApiUrls.userPool(poolId)}/tags`,
  provisionedLimit: (category: string) => `/api/cognito/provisioned-limits/${category}`,
};

export const OTHER_POOL_ID = 'us-east-1_OtherPool2';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** An ISO date the given number of days before now, for the lists' relative times. */
export function daysAgo(days: number): string {
  return new Date(Date.now() - days * MS_PER_DAY).toISOString();
}
