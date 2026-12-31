import { resourceHref } from '../services/resource-pages';
import { wafKeyFromArn } from '../services/waf/waf-paths';
import { RouterLink } from './RouterLink';

/** The name of a web ACL, which leads to its page. Plain text when Playground has no page. */
export function WebAclLink({ arn }: { arn: string }) {
  const name = wafKeyFromArn(arn)?.name ?? arn;
  const href = resourceHref(arn);
  return href ? <RouterLink href={href}>{name}</RouterLink> : <>{name}</>;
}
