import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';

import { isUnsupported } from '../../../api/client';
import { RouterLink } from '../../../components/RouterLink';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { ec2Paths } from '../../ec2/ec2-paths';
import { pluralize, vpcTitle } from './vpc-display';
import { useDeleteVpc, useVpcResourceMap } from './vpcs-queries';
import type { ResourceMapConnectionType, VpcResourceMap, VpcSummary } from './vpcs-types';

const CONFIRMATION_TEXT = 'delete';

interface DeleteVpcModalProps {
  vpc: Pick<VpcSummary, 'vpcId' | 'name'>;
  onDismiss: () => void;
  onDeleted: () => void;
}

/**
 * The resources that go with the VPC, as count lines; types with none are left out. A VPN or
 * transit gateway can serve other networks, so the VPC only leaves it.
 */
export function deletedResourceLines(resourceMap: VpcResourceMap): string[] {
  const connections = (type: ResourceMapConnectionType) =>
    resourceMap.connections.filter((connection) => connection.type === type).length;
  const { otherResources } = resourceMap;
  const lines: Array<[count: number, singular: string, outcome?: string]> = [
    [resourceMap.subnets.length, 'subnet'],
    [resourceMap.routeTables.length, 'route table'],
    [connections('internet-gateway'), 'internet gateway', 'detached and deleted'],
    [connections('egress-only-internet-gateway'), 'egress-only internet gateway'],
    [connections('carrier-gateway'), 'carrier gateway'],
    [otherResources.networkAcls, 'network ACL'],
    [otherResources.securityGroups, 'security group'],
    [connections('nat-gateway'), 'NAT gateway'],
    [connections('vpc-endpoint'), 'VPC endpoint'],
    [otherResources.instanceConnectEndpoints, 'EC2 Instance Connect endpoint'],
    [connections('peering-connection'), 'peering connection'],
    [otherResources.flowLogs, 'flow log'],
    [connections('virtual-private-gateway'), 'virtual private gateway', 'detached, not deleted'],
    [connections('transit-gateway'), 'transit gateway attachment'],
    [otherResources.encryptionControls, 'encryption control'],
  ];
  return lines
    .filter(([count]) => count > 0)
    .map(
      ([count, singular, outcome]) =>
        `${pluralize(count, singular)}${outcome ? ` (${outcome})` : ''}`,
    );
}

/** "Delete VPC" with the resources it removes; mount it only while it is open. */
export function DeleteVpcModal({ vpc, onDismiss, onDeleted }: DeleteVpcModalProps) {
  const { notify } = useNotifications();
  const resourceMap = useVpcResourceMap(vpc.vpcId);
  const deleteVpc = useDeleteVpc();
  const hasNatGateways = (resourceMap.data?.connections ?? []).some(
    (connection) => connection.type === 'nat-gateway',
  );

  // A refusal repeats the ones it knows. A late failure can have a new one, which says why.
  const blockers = (resourceMap.data?.deletionBlockers ?? []).filter(
    (message) => !deleteVpc.error?.message.includes(message),
  );

  function confirmDelete(): void {
    deleteVpc.mutate(vpc.vpcId, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully deleted VPC ${vpc.vpcId}` });
        onDeleted();
      },
    });
  }

  return (
    <TypedConfirmationModal
      visible
      title="Delete VPC"
      confirmationText={CONFIRMATION_TEXT}
      fieldLabel={`To confirm deletion, type "${CONFIRMATION_TEXT}" in the field:`}
      confirmLabel="Delete"
      loading={deleteVpc.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="s">
        <Box variant="strong">{vpcTitle(vpc)}</Box>
        <Box variant="p">
          Are you sure that you want to delete this VPC? The following resources will also be
          deleted:
        </Box>
        {resourceMap.isPending && <Spinner />}
        {resourceMap.error && (
          <Alert type="error" header="Failed to load the VPC's resources">
            {resourceMap.error.message}
          </Alert>
        )}
        {resourceMap.data && (
          <ul>
            {deletedResourceLines(resourceMap.data).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {hasNatGateways && (
          <Box variant="p">
            Elastic IP addresses of the NAT gateways are not released. Release them on the{' '}
            <RouterLink href={ec2Paths.elasticIps}>Elastic IPs page</RouterLink>.
          </Box>
        )}
        {blockers.map((message) => (
          <Alert key={message} type="warning">
            {message}
          </Alert>
        ))}
        {deleteVpc.error && (
          <Alert
            type={isUnsupported(deleteVpc.error) ? 'info' : 'error'}
            header={`Failed to delete VPC ${vpc.vpcId}`}
          >
            {deleteVpc.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
