import { CopyableValue } from '../../components/CopyableValue';
import { RouterLink } from '../../components/RouterLink';
import { resourceHref } from '../resource-pages';

/** The execution role with its copy button and a link to its page in IAM. */
export function IamRoleValue({ roleArn }: { roleArn: string }) {
  const href = resourceHref(roleArn);
  return (
    <CopyableValue label="IAM role ARN" value={roleArn}>
      {href === null ? roleArn : <RouterLink href={href}>{roleArn}</RouterLink>}
    </CopyableValue>
  );
}
