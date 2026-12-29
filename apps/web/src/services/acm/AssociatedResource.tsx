import { RouterLink } from '../../components/RouterLink';
import { resourceHref } from '../resource-pages';

/** The ARN of a resource that uses a certificate, linked when Playground has a page for it. */
export function AssociatedResource({ arn }: { arn: string }) {
  const href = resourceHref(arn);
  return href ? <RouterLink href={href}>{arn}</RouterLink> : arn;
}
