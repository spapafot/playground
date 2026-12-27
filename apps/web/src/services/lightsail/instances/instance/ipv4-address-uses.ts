import type { DomainEntrySummary, DomainSummary } from '../../domains/domains-types';
import { canReachInstance } from '../../networking/distribution-origin';
import type { DistributionSummary } from '../../networking/networking-types';
import type { InstanceDetail } from '../instances-types';

/** What no longer reaches an instance once its IPv4 addresses are gone. */
export interface Ipv4AddressUses {
  distributionNames: string[];
  records: { zoneName: string; record: DomainEntrySummary }[];
}

/**
 * The distributions and DNS records that use the IPv4 addresses of an instance. A dual-stack
 * origin is not one of them: the instance still answers on its IPv6 address.
 */
export function ipv4AddressUses(
  {
    name,
    publicIpAddress,
    privateIpAddress,
  }: Pick<InstanceDetail, 'name' | 'publicIpAddress' | 'privateIpAddress'>,
  distributions: readonly DistributionSummary[],
  zones: readonly DomainSummary[],
): Ipv4AddressUses {
  const addresses = [publicIpAddress, privateIpAddress].filter((address) => address !== null);
  return {
    distributionNames: distributions
      .filter(
        ({ origin }) =>
          origin?.resourceType === 'Instance' &&
          origin.name === name &&
          !canReachInstance(origin.ipAddressType, 'ipv6'),
      )
      .map((distribution) => distribution.name),
    records: zones.flatMap((zone) =>
      zone.entries
        .filter((record) => addresses.includes(record.target))
        .map((record) => ({ zoneName: zone.name, record })),
    ),
  };
}
