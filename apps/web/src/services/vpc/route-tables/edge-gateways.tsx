import { RouterLink } from '../../../components/RouterLink';
import { VirtualPrivateGatewayLink } from '../components/network-links';
import { vpcPaths } from '../vpc-paths';

/** Only internet gateways and virtual private gateways take a route table. */
export function isInternetGateway(gatewayId: string): boolean {
  return gatewayId.startsWith('igw-');
}

export function formatEdgeGatewayType(gatewayId: string): string {
  return isInternetGateway(gatewayId) ? 'Internet gateway' : 'Virtual private gateway';
}

/** An edge gateway's ID as a link to its page. */
export function EdgeGatewayLink({ gatewayId }: { gatewayId: string }) {
  if (!isInternetGateway(gatewayId)) return <VirtualPrivateGatewayLink gatewayId={gatewayId} />;
  return <RouterLink href={vpcPaths.internetGateway(gatewayId)}>{gatewayId}</RouterLink>;
}
