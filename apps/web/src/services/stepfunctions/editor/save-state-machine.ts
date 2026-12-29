import { saveWithServiceRole } from '../../../components/save-with-service-role';
import type { ServiceRoleChoice } from '../../../components/service-role';
import type { EditorValues, RoleChoice } from './editor-values';
import { roleUsageOf } from './role-usage';

const SERVICE_ID = 'stepfunctions';

function toServiceRoleChoice(role: RoleChoice, newRoleName: string): ServiceRoleChoice {
  return role.kind === 'new'
    ? { mode: 'new', roleName: newRoleName }
    : { mode: 'existing', roleArn: role.roleArn };
}

/** Runs `save` with the ARN of the chosen role, which is made first when it is a new one. */
export function saveWithExecutionRole<Result>(
  values: EditorValues,
  newRoleName: string,
  save: (roleArn: string) => Promise<Result>,
): Promise<Result> {
  return saveWithServiceRole(toServiceRoleChoice(values.role, newRoleName), SERVICE_ID, save, {
    details: { ...roleUsageOf(values) },
  });
}
