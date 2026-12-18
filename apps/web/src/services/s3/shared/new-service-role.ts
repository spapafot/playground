import { request } from '../../../api/client';
import {
  resolveServiceRoleArn,
  type ServiceRoleChoice,
  type ServiceRoleOption,
} from '../../../components/service-role';

interface CreatedServiceRole {
  role: ServiceRoleOption;
  /** False when a role of that name already trusted the service; that role is kept. */
  created: boolean;
}

async function deleteNewRole(serviceId: string, roleName: string): Promise<void> {
  try {
    await request(`/${serviceId}/service-roles/${encodeURIComponent(roleName)}`, {
      method: 'DELETE',
    });
  } catch {
    // The form shows why the create failed; a role left behind is reused by its name next time
  }
}

/**
 * Runs create with the chosen service role. A new role is made first, because create needs its
 * ARN, and deleted again when create fails, so a failed form leaves no role behind. check runs
 * before anything is made, for what the form can find out itself; it throws to stop the create.
 */
export async function createWithServiceRole<Result>(
  choice: ServiceRoleChoice,
  serviceId: string,
  create: (roleArn: string) => Promise<Result>,
  check: () => Promise<void> = async () => {},
): Promise<Result> {
  await check();
  if (choice.mode === 'existing') return create(await resolveServiceRoleArn(choice, serviceId));
  const { role, created } = await request<CreatedServiceRole>(`/${serviceId}/service-roles`, {
    method: 'POST',
    body: { roleName: choice.roleName },
  });
  try {
    return await create(role.arn);
  } catch (error) {
    if (created) await deleteNewRole(serviceId, role.name);
    throw error;
  }
}
