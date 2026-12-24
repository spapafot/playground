import { useQueries } from '@tanstack/react-query';

import { useInstances } from '../../ec2/instances/instances-queries';
import type { InstanceSummary } from '../../ec2/instances/instances-types';
import { iamApi } from '../iam-api';
import { iamQueryKeys } from '../iam-queries';

export interface DeletedInstanceProfile {
  name: string;
  /** The instances that have the profile, also the stopped ones. */
  instances: InstanceSummary[];
}

export interface RoleInstanceProfiles {
  /** Profiles with the name of their role, which are deleted with it. */
  deleted: DeletedInstanceProfile[];
  /** Roles in a profile with another name, which cannot be deleted. */
  blocked: { roleName: string; profileNames: string[] }[];
  /** True when a role or the instances could not be read, so the rest may be incomplete. */
  isIncomplete: boolean;
}

function profileName(arn: string): string {
  return arn.slice(arn.lastIndexOf('/') + 1);
}

/** What deleting the roles means for the instance profiles that they are in. */
export function useRoleInstanceProfiles(roleNames: readonly string[]): RoleInstanceProfiles {
  const instances = useInstances();
  const roles = useQueries({
    queries: roleNames.map((roleName) => ({
      queryKey: iamQueryKeys.role(roleName),
      queryFn: () => iamApi.getRole(roleName),
    })),
  });

  const deleted: DeletedInstanceProfile[] = [];
  const blocked: RoleInstanceProfiles['blocked'] = [];
  for (const { data: role } of roles) {
    if (!role) continue;
    const otherNames = role.instanceProfileArns
      .map(profileName)
      .filter((name) => name !== role.roleName);
    if (otherNames.length > 0) {
      blocked.push({ roleName: role.roleName, profileNames: otherNames });
      continue;
    }
    for (const arn of role.instanceProfileArns) {
      deleted.push({
        name: profileName(arn),
        instances: (instances.data ?? []).filter(
          (instance) => instance.iamInstanceProfileArn === arn && instance.state !== 'terminated',
        ),
      });
    }
  }
  const isIncomplete = instances.isError || roles.some((role) => role.isError);
  return { deleted, blocked, isIncomplete };
}
