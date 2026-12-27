import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../../components/RouterLink';
import { lightsailPaths } from '../../lightsail-paths';
import type { Ipv4AddressUses } from './ipv4-address-uses';

/** What a change to IPv6-only cuts off from the instance, or nothing when nothing uses IPv4. */
export function Ipv4AddressUsesAlert({ distributionNames, records }: Ipv4AddressUses) {
  if (distributionNames.length === 0 && records.length === 0) return null;
  return (
    <Alert type="warning" header="These use the IPv4 address that is removed">
      <SpaceBetween size="xs">
        <ul>
          {distributionNames.map((name) => (
            <li key={name}>
              The distribution{' '}
              <RouterLink href={lightsailPaths.distribution(name, 'origin')}>{name}</RouterLink>{' '}
              connects to this instance over IPv4.
            </li>
          ))}
          {records.map(({ zoneName, record }) => (
            <li key={`${zoneName}/${record.id}`}>
              The {record.type} record {record.name} in the DNS zone{' '}
              <RouterLink href={lightsailPaths.domain(zoneName)}>{zoneName}</RouterLink> points to{' '}
              {record.target}.
            </li>
          ))}
        </ul>
        <span>
          After the change they no longer reach the instance, until you change them to IPv6 too. A
          change back to dual-stack gives the instance another IPv4 address.
        </span>
      </SpaceBetween>
    </Alert>
  );
}
