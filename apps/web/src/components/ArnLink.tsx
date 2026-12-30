import { resourceHref } from '../services/resource-pages';
import { RouterLink } from './RouterLink';

/** An ARN that leads to the page of its resource, or plain text when Playground has no page. */
export function ArnLink({ arn }: { arn: string }) {
  const href = resourceHref(arn);
  return href ? <RouterLink href={href}>{arn}</RouterLink> : <>{arn}</>;
}
