import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { instanceLabel } from '../../ec2/instances/instance-rules';
import type { RoleInstanceProfiles } from './role-instance-profiles';

/** What the Delete role dialog says about instance profiles in use or with another name. */
export function InstanceProfileAlerts({ profiles }: { profiles: RoleInstanceProfiles }) {
  const { deleted, blocked, isIncomplete } = profiles;
  const used = deleted.filter((profile) => profile.instances.length > 0);
  if (used.length === 0 && blocked.length === 0 && !isIncomplete) return null;
  return (
    <SpaceBetween size="s">
      {used.map(({ name, instances }) => (
        <Alert key={name} type="warning">
          Instances use the instance profile {name}: {instances.map(instanceLabel).join(', ')}.
          Without it, their applications lose the permissions of the role.
        </Alert>
      ))}
      {blocked.map(({ roleName, profileNames }) => (
        <Alert key={roleName} type="warning">
          The role {roleName} cannot be deleted, because it is in{' '}
          {profileNames.length === 1 ? 'an instance profile' : 'instance profiles'} with another
          name: {profileNames.join(', ')}. Remove the role from{' '}
          {profileNames.length === 1 ? 'it' : 'them'} with the AWS CLI or an SDK first.
        </Alert>
      ))}
      {isIncomplete && (
        <Alert type="warning">
          The instance profiles or the instances could not be loaded, so an instance may still use a
          profile that is deleted.
        </Alert>
      )}
    </SpaceBetween>
  );
}
