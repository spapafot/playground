import type { ServiceRoleChoice } from '../../components/service-role';

/** The role that a form shows, as a text for the alert about changes made elsewhere. */
export function describeServiceRole(role: ServiceRoleChoice): string {
  return role.mode === 'new' ? `${role.roleName} (new)` : (role.roleArn ?? '');
}
