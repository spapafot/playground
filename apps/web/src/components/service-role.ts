import { request } from '../api/client';

/** The console's service role choice on forms that hand a role to an AWS service. */
export type ServiceRoleChoice =
  { mode: 'new'; roleName: string } | { mode: 'existing'; roleArn: string | null };

/** What a service's GET /api/<service>/service-roles returns for each role. */
export interface ServiceRoleOption {
  name: string;
  arn: string;
  /** The services the trust policy lets assume the role, for example bedrock.amazonaws.com. */
  servicePrincipals: string[];
  createdAt: string | null;
}

// IAM's own rule for role names
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
const SUFFIX_LENGTH = 4;

/** For example "AmazonBedrockExecutionRoleForKnowledgeBase_a1b2", as the console suggests. */
export function suggestRoleName(prefix: string): string {
  const suffix = Math.random()
    .toString(36)
    .slice(2, 2 + SUFFIX_LENGTH);
  return `${prefix}_${suffix}`;
}

/** The form error for the choice, or null when it is complete. */
export function serviceRoleError(choice: ServiceRoleChoice): string | null {
  if (choice.mode === 'existing') return choice.roleArn ? null : 'Choose a service role.';
  if (!choice.roleName) return 'Enter a role name.';
  if (!ROLE_NAME_PATTERN.test(choice.roleName)) {
    return 'Use up to 64 letters, numbers and the characters + = , . @ _ -';
  }
  return null;
}

/** ['<service>', 'shared', 'service-roles'], under the service's own query keys. */
export function serviceRolesQueryKey(serviceId: string): readonly string[] {
  return [serviceId, 'shared', 'service-roles'];
}

export async function listServiceRoleOptions(serviceId: string): Promise<ServiceRoleOption[]> {
  return (await request<{ roles: ServiceRoleOption[] }>(`/${serviceId}/service-roles`)).roles;
}

/**
 * The role ARN to send. A new role is created first through the service's
 * POST /api/<service>/service-roles, which makes it trust that service. `details` adds fields that
 * service's route takes, such as what the new role must be allowed to do.
 */
export async function resolveServiceRoleArn(
  choice: ServiceRoleChoice,
  serviceId: string,
  details: Record<string, string> = {},
): Promise<string> {
  if (choice.mode === 'existing') {
    if (!choice.roleArn) throw new Error('No service role was chosen.');
    return choice.roleArn;
  }
  const response = await request<{ role: ServiceRoleOption }>(`/${serviceId}/service-roles`, {
    method: 'POST',
    body: { roleName: choice.roleName, ...details },
  });
  return response.role.arn;
}
