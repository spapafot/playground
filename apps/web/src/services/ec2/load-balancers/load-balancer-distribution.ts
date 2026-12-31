import type { CreateDistributionInput, Distribution } from '../../cloudfront/cloudfront-types';
import {
  initialValues,
  toCreateInput,
  withDomainName,
  withOriginType,
} from '../../cloudfront/create/create-form';
import { NO_WEB_ACL_VALUES } from '../../cloudfront/security/web-acl-form';
import type { LoadBalancerSummary } from './load-balancer-types';

/** The console puts CloudFront only in front of a load balancer that the internet can reach. */
export function canUseCloudFront(scheme: string): boolean {
  return scheme === 'internet-facing';
}

/**
 * A distribution with the settings that CloudFront recommends for a load balancer, and with a new
 * web ACL with the recommended protections, as the console makes it. The emulator serves all
 * listeners on one port, by protocol, so that HTTPS is only for one without HTTP.
 */
export function toDistributionInput(
  { name, dnsName }: Pick<LoadBalancerSummary, 'name' | 'dnsName'>,
  listenerProtocols: readonly (string | undefined)[],
): CreateDistributionInput {
  const values = withDomainName(
    {
      ...withOriginType(initialValues(), 'load-balancer'),
      name,
      description: `In front of the load balancer ${name}`,
      webAcl: { ...NO_WEB_ACL_VALUES, isEnabled: true },
    },
    dnsName ?? '',
  );
  const isHttpsOnly =
    listenerProtocols.length > 0 && listenerProtocols.every((protocol) => protocol === 'HTTPS');
  const protocolPolicy = isHttpsOnly ? 'https-only' : 'http-only';
  return toCreateInput({ ...values, origin: { ...values.origin, protocolPolicy } });
}

/** The distributions with the load balancer as an origin. */
export function distributionsOf(
  distributions: readonly Distribution[],
  { dnsName }: Pick<LoadBalancerSummary, 'dnsName'>,
): Distribution[] {
  return distributions.filter(
    ({ originDomainNames }) => dnsName !== null && originDomainNames.includes(dnsName),
  );
}
