import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { resourceNameFromArn } from '../eventbridge-format';
import { resourceHref } from './resource-href';

/** The name behind an ARN, linked to its Playground page. Without a page it shows the ARN. */
export function ResourceLink({ arn }: { arn: string | null }) {
  if (!arn) return EMPTY_VALUE;
  const href = resourceHref(arn);
  return href ? <RouterLink href={href}>{resourceNameFromArn(arn)}</RouterLink> : arn;
}
