import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatValue } from '../ec2-format';
import { ActionModal } from '../network-interfaces/ActionModal';
import { useDisassociateElasticIp, useReleaseElasticIps } from './elastic-ips-queries';
import type { ElasticIpSummary } from './elastic-ip-types';

interface DisassociateElasticIpModalProps {
  address: Pick<
    ElasticIpSummary,
    'allocationId' | 'associationId' | 'publicIp' | 'instanceId' | 'networkInterfaceId'
  >;
  onDismiss: () => void;
}

/** "Disassociate Elastic IP address"; mount it only while it is open. */
export function DisassociateElasticIpModal({
  address,
  onDismiss,
}: DisassociateElasticIpModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const disassociate = useDisassociateElasticIp();

  function confirm(): void {
    disassociate.mutate(address, {
      onSuccess: () =>
        notify({ type: 'success', content: 'Elastic IP address disassociated successfully.' }),
      onError: (error) => reportError(error, 'Failed to disassociate Elastic IP address'),
      onSettled: onDismiss,
    });
  }

  return (
    <ActionModal
      header="Disassociate Elastic IP address"
      confirmLabel="Disassociate"
      loading={disassociate.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">Are you sure that you want to disassociate this Elastic IP address?</Box>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Elastic IP address', value: address.publicIp },
            { label: 'Instance ID', value: formatValue(address.instanceId) },
            { label: 'Network interface ID', value: formatValue(address.networkInterfaceId) },
          ]}
        />
      </SpaceBetween>
    </ActionModal>
  );
}

interface ReleaseElasticIpsModalProps {
  addresses: readonly ElasticIpSummary[];
  onDismiss: () => void;
  onReleased: (allocationIds: string[]) => void;
}

/** "Release Elastic IP addresses"; an associated address answers InvalidIPAddress.InUse. */
export function ReleaseElasticIpsModal({
  addresses,
  onDismiss,
  onReleased,
}: ReleaseElasticIpsModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const release = useReleaseElasticIps();

  function confirm(): void {
    release.mutate(addresses, {
      onSuccess: ({ succeeded, failures }) => {
        if (succeeded.length > 0) {
          notify({
            type: 'success',
            content:
              succeeded.length === 1
                ? `Elastic IP address ${succeeded[0]?.publicIp} released successfully.`
                : `${succeeded.length} Elastic IP addresses released successfully.`,
          });
          onReleased(succeeded.map((address) => address.allocationId));
        }
        for (const { item, error } of failures) {
          reportError(error, `Failed to release Elastic IP address ${item.publicIp}`);
        }
      },
      onError: (error) => reportError(error, 'Failed to release Elastic IP addresses'),
      onSettled: onDismiss,
    });
  }

  return (
    <ActionModal
      header="Release Elastic IP addresses"
      confirmLabel="Release"
      loading={release.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box variant="p">
          Are you sure that you want to release the following Elastic IP addresses?
        </Box>
        <ul>
          {addresses.map((address) => (
            <li key={address.allocationId}>
              <b>{address.publicIp}</b> ({address.allocationId})
            </li>
          ))}
        </ul>
      </SpaceBetween>
    </ActionModal>
  );
}
