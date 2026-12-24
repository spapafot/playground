import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { ChangeAttributeModal } from './NetworkInterfaceModals';
import type { NetworkInterfaceSummary } from './network-interface-types';
import {
  isHostnameTypeAvailable,
  PUBLIC_HOSTNAME_TYPES,
  type PublicHostnameType,
} from './public-hostname-types';

interface PublicHostnameTypeModalProps {
  networkInterface: NetworkInterfaceSummary;
  onDismiss: () => void;
}

/** "Modify public hostname type"; the addresses of the interface decide which types it can have. */
export function PublicHostnameTypeModal({
  networkInterface,
  onDismiss,
}: PublicHostnameTypeModalProps) {
  const id = networkInterface.networkInterfaceId;
  const available = PUBLIC_HOSTNAME_TYPES.filter(({ value }) =>
    isHostnameTypeAvailable(value, networkInterface),
  );
  const [current] = useState(networkInterface.publicHostnameType);
  const [chosen, setChosen] = useState<string | null>(
    current ??
      available.find(({ value }) => value === 'public-ipv4-dns-name')?.value ??
      available[0]?.value ??
      null,
  );
  const change = available.find(({ value }) => value === chosen);
  return (
    <ChangeAttributeModal
      networkInterface={networkInterface}
      onDismiss={onDismiss}
      header="Modify public hostname type"
      confirmLabel="Modify"
      successText={`Successfully modified the public hostname type of ${id}`}
      change={change && change.value !== current ? { publicHostnameType: change.value } : null}
    >
      <RadioGroup
        ariaLabel="Public hostname type"
        value={chosen}
        items={PUBLIC_HOSTNAME_TYPES.map(({ value, label, description }) => ({
          value,
          label,
          description,
          disabled: !isHostnameTypeAvailable(value, networkInterface),
        }))}
        onChange={({ detail }) => setChosen(detail.value as PublicHostnameType)}
      />
    </ChangeAttributeModal>
  );
}
