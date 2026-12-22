import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Modal from '@cloudscape-design/components/modal';
import Spinner from '@cloudscape-design/components/spinner';

import { ManageIpAddressesModal } from '../../network-interfaces/ManageIpAddressesModal';
import { useNetworkInterfaces } from '../../network-interfaces/network-interfaces-queries';
import type { InstanceSummary } from '../instances-types';

interface ActionModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

/** "Manage IP addresses" for the instance's network interfaces, the primary one first. */
export function InstanceIpAddressesModal({ instance, onDismiss }: ActionModalProps) {
  const interfaces = useNetworkInterfaces();
  const attached = (interfaces.data ?? [])
    .filter((candidate) => candidate.attachment?.instanceId === instance.instanceId)
    .sort(
      (first, second) =>
        (first.attachment?.deviceIndex ?? 0) - (second.attachment?.deviceIndex ?? 0),
    );
  if (attached.length > 0) {
    return <ManageIpAddressesModal networkInterfaces={attached} onDismiss={onDismiss} />;
  }
  return (
    <Modal visible header="Manage IP addresses" closeAriaLabel="Close dialog" onDismiss={onDismiss}>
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
