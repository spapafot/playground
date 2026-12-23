import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Modal from '@cloudscape-design/components/modal';
import Spinner from '@cloudscape-design/components/spinner';
import type { ReactNode } from 'react';

import type { NetworkInterfaceSummary } from '../../network-interfaces/network-interface-types';
import { useNetworkInterfaces } from '../../network-interfaces/network-interfaces-queries';
import type { InstanceSummary } from '../instances-types';

interface InstanceInterfacesModalProps {
  instance: InstanceSummary;
  /** The header of the dialog, shown while the interfaces load. */
  header: string;
  onDismiss: () => void;
  /** The network interface dialog for the instance's interfaces, the primary one first. */
  children: (networkInterfaces: readonly NetworkInterfaceSummary[]) => ReactNode;
}

/** Opens a dialog of the network interfaces area for the interfaces of an instance. */
export function InstanceInterfacesModal({
  instance,
  header,
  onDismiss,
  children,
}: InstanceInterfacesModalProps) {
  const interfaces = useNetworkInterfaces();
  const attached = (interfaces.data ?? [])
    .filter((candidate) => candidate.attachment?.instanceId === instance.instanceId)
    .sort(
      (first, second) =>
        (first.attachment?.deviceIndex ?? 0) - (second.attachment?.deviceIndex ?? 0),
    );
  if (attached.length > 0) return children(attached);
  return (
    <Modal visible header={header} closeAriaLabel="Close dialog" onDismiss={onDismiss}>
      {interfaces.isPending ? (
        <Box textAlign="center">
          <Spinner size="large" />
        </Box>
      ) : (
        <Alert
          type={interfaces.error ? 'error' : 'info'}
          header={interfaces.error ? 'Failed to load the network interfaces' : undefined}
        >
          {interfaces.error?.message ?? 'The instance has no network interfaces.'}
        </Alert>
      )}
    </Modal>
  );
}
