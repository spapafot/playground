import Alert from '@cloudscape-design/components/alert';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueries } from '@tanstack/react-query';

import { iamApi } from '../../../iam/iam-api';
import { iamPaths } from '../../../iam/iam-paths';
import { iamQueryKeys } from '../../../iam/iam-queries';
import { roleNameOf } from '../role-form';
import { allowsTagSession } from '../trust-policy';

/**
 * Names the roles whose trust policy lacks sts:TagSession. Mount it only with an active claim
 * mapping. A role that cannot be read is left out: the form cannot say anything about it.
 */
export function TagSessionWarning({ roleArns }: { roleArns: readonly string[] }) {
  const roleNames = [...new Set(roleArns.filter(Boolean).map(roleNameOf))];
  const roles = useQueries({
    queries: roleNames.map((roleName) => ({
      queryKey: iamQueryKeys.role(roleName),
      queryFn: () => iamApi.getRole(roleName),
    })),
  });
  const refusingRoles = roleNames.filter((_name, index) => {
    const role = roles[index]?.data;
    return role !== undefined && !allowsTagSession(role.trustPolicy);
  });
  if (refusingRoles.length === 0) return null;
  return (
    <Alert type="warning" header="Users will get no credentials with this role">
      <SpaceBetween size="xs">
        {refusingRoles.map((roleName) => (
          <div key={roleName}>
            The trust policy of <b>{roleName}</b> does not permit sts:TagSession, which attributes
            for access control need.{' '}
            <Link external href={iamPaths.editTrustPolicy(roleName)}>
              Edit trust policy
            </Link>
          </div>
        ))}
      </SpaceBetween>
    </Alert>
  );
}
