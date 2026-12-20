import { request } from '../../../api/client';
import type { ServiceRoleChoice } from '../../../components/service-role';
import type { AccountSettings } from '../apigateway-types';

/** What PUT /account/cloudwatch-role takes: a role to use, one to make, or none. */
export type CloudWatchRoleInput =
  { mode: 'existing'; roleArn: string } | { mode: 'new'; roleName: string } | { mode: 'none' };

export function toCloudWatchRoleInput(choice: ServiceRoleChoice): CloudWatchRoleInput {
  if (choice.mode === 'new') return { mode: 'new', roleName: choice.roleName.trim() };
  return { mode: 'existing', roleArn: choice.roleArn ?? '' };
}

export const accountApi = {
  updateCloudWatchRole: async (input: CloudWatchRoleInput): Promise<AccountSettings> =>
    (
      await request<{ account: AccountSettings }>('/apigateway/account/cloudwatch-role', {
        method: 'PUT',
        body: input,
      })
    ).account,
};
