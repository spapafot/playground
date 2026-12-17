import { request } from '../../../api/client';
import type { ServiceRoleChoice, ServiceRoleOption } from '../../../components/service-role';

/** What a new role must be allowed to reach. */
export interface RoleUsage {
  targetArns: string[];
  sourceArns?: string[];
  taskDefinitionArns?: string[];
  logGroupArns?: string[];
  /** What the key field holds. A key ID or an alias can't be named in a policy and is left out. */
  kmsKeyArns?: string[];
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
    body: {
      roleName: choice.roleName,
      service,
      ...usage,
      kmsKeyArns: usage.kmsKeyArns?.filter((key) => key.startsWith('arn:')),
    },
  });
  return role.arn;
}
