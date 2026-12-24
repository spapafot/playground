import { useState } from 'react';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ActionDialog } from '../components/ActionDialog';
import { TunnelSelect } from './TunnelSelect';
import { useRenewTunnelCertificate, useVpnConnection } from './vpn-connections-queries';

interface RenewTunnelCertificateDialogProps {
  connectionId: string;
  onDismiss: () => void;
}

/** "Modify VPN tunnel certificate": AWS gives its side of one tunnel a new certificate. */
export function RenewTunnelCertificateDialog({
  connectionId,
  onDismiss,
}: RenewTunnelCertificateDialogProps) {
  // The list, which opens the dialog too, has no tunnels
  const connection = useVpnConnection(connectionId);
  const [outsideIpAddress, setOutsideIpAddress] = useState<string | null>(null);
  return (
    <ActionDialog
      title="Modify VPN tunnel certificate"
      confirmLabel="Modify certificate"
      action={useRenewTunnelCertificate()}
      toInput={() => (outsideIpAddress ? { connectionId, outsideIpAddress } : null)}
      successText={`Tunnel ${outsideIpAddress} of VPN connection ${connectionId} has a new certificate.`}
      failureHeader={`Failed to modify the certificate of tunnel ${outsideIpAddress}`}
      onDismiss={onDismiss}
    >
      {(showErrors) => {
        if (connection.error) {
          return (
            <ResourceErrorAlert
              error={connection.error}
              resourceLabel="VPN connection"
              onRetry={() => void connection.refetch()}
            />
          );
        }
        if (!connection.data) return <LoadingState text="Loading tunnels" />;
        return (
          <TunnelSelect
            tunnels={connection.data.tunnels}
            outsideIpAddress={outsideIpAddress}
            showErrors={showErrors}
            onChange={setOutsideIpAddress}
          />
        );
      }}
    </ActionDialog>
  );
}
