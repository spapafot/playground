import { request } from '../../../api/client';
import type { AccountAttributes, ResourceCounts } from './dashboard-types';

const DASHBOARD_API_PATH = '/ec2/dashboard';

export const dashboardApi = {
  getResourceCounts: async (): Promise<ResourceCounts> =>
    (await request<{ resourceCounts: ResourceCounts }>(DASHBOARD_API_PATH)).resourceCounts,

  getAccountAttributes: async (): Promise<AccountAttributes> =>
    (
      await request<{ accountAttributes: AccountAttributes }>(
        `${DASHBOARD_API_PATH}/account-attributes`,
      )
    ).accountAttributes,
};
