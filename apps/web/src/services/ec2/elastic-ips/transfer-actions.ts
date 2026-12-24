import type { ButtonDropdownProps } from '@cloudscape-design/components/button-dropdown';

import type { ElasticIpSummary } from './elastic-ip-types';

export function hasPendingTransfer(address: ElasticIpSummary): boolean {
  return address.transfer?.status === 'pending';
}

/** "Update reverse DNS" and the transfer items, for the selected addresses. */
export function dnsAndTransferItems(
  addresses: readonly ElasticIpSummary[],
): ButtonDropdownProps.Item[] {
  return [
    { id: 'reverse-dns', text: 'Update reverse DNS', disabled: addresses.length !== 1 },
    {
      id: 'enable-transfers',
      text: 'Enable transfers',
      disabled: addresses.length === 0 || addresses.some(hasPendingTransfer),
    },
    {
      id: 'disable-transfers',
      text: 'Disable transfers',
      disabled: addresses.length === 0 || !addresses.every(hasPendingTransfer),
    },
  ];
}
