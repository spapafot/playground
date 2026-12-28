import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { iamPaths } from '../../iam/iam-paths';

interface RoleLinkProps {
  roleArn: string | null;
  /** The console shows the whole ARN on some pages. */
  showsArn?: boolean;
}

/** The name of a role with a link to its page in IAM. */
export function RoleLink({ roleArn, showsArn = false }: RoleLinkProps) {
  if (!roleArn) return <>{EMPTY_VALUE}</>;
  const roleName = roleArn.split('/').at(-1) ?? roleArn;
  return <RouterLink href={iamPaths.role(roleName)}>{showsArn ? roleArn : roleName}</RouterLink>;
}
