import { request } from '../../../api/client';
import type { ServiceRoleChoice, ServiceRoleOption } from '../../../components/service-role';

/** What a new role must be allowed to reach. */
export interface RoleUsage {
  targetArns: string[];
  sourceArns?: string[];
  taskDefinitionArns?: string[];
}

/**
 * The ARN of the chosen role. A new role is created first, trusted by the given service and
 * allowed to reach the resources named in `usage` and nothing else.
 */
export async function resolveRoleArn(
  choice: ServiceRoleChoice,
  service: 'events' | 'scheduler' | 'pipes',
  usage: RoleUsage,
): Promise<string> {
  if (choice.mode === 'existing') return choice.roleArn ?? '';
  const { role } = await request<{ role: ServiceRoleOption }>('/eventbridge/service-roles', {
    method: 'POST',
    body: { roleName: choice.roleName, service, ...usage },
  });
  return role.arn;
}
