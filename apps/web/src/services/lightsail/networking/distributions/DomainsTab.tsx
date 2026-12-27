import SpaceBetween from '@cloudscape-design/components/space-between';

import type { DistributionSummary } from '../networking-types';
import { CustomDomainsContainer } from './CustomDomainsContainer';
import { WebAddressContainer } from './WebAddressContainer';

/** "Domains" (built without a capture): a Lightsail web address or custom domains. */
export function DomainsTab({ distribution }: { distribution: DistributionSummary }) {
  return (
    <SpaceBetween size="l">
      <WebAddressContainer distribution={distribution} />
      <CustomDomainsContainer distribution={distribution} />
    </SpaceBetween>
  );
}
