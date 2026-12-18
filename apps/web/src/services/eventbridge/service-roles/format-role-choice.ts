import type { ServiceRoleChoice } from '../../../components/service-role';
import { EMPTY_VALUE } from '../../../config';
import { resourceNameFromArn } from '../eventbridge-format';

/** The role as a review step names it. */
export function formatRoleChoice(role: ServiceRoleChoice): string {
  return role.mode === 'new'
    ? `${role.roleName} (new)`
    : resourceNameFromArn(role.roleArn ?? '') || EMPTY_VALUE;
}
