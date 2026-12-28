import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { iamPaths } from '../../iam/iam-paths';

/** The name of a role with a link to its page in IAM. */
export function RoleLink({ roleArn }: { roleArn: string | null }) {
  if (!roleArn) return <>{EMPTY_VALUE}</>;
  const roleName = roleArn.split('/').at(-1) ?? roleArn;
  return <RouterLink href={iamPaths.role(roleName)}>{roleName}</RouterLink>;
}
