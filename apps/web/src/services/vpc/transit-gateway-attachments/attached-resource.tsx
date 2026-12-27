import { formatValue } from '../../ec2/ec2-format';
import { ResourceLink, VpcLink } from '../components/network-links';
import { vpnConnectionPaths } from '../vpc-paths';
import { VPC_RESOURCE_TYPE, VPN_RESOURCE_TYPE } from './attachments-api';

const RESOURCE_TYPE_LABELS: Readonly<Record<string, string>> = {
  [VPC_RESOURCE_TYPE]: 'VPC',
  [VPN_RESOURCE_TYPE]: 'VPN',
  'direct-connect-gateway': 'Direct Connect gateway',
  peering: 'Peering connection',
  connect: 'Connect',
};

export interface AttachedResource {
  resourceType: string | null;
  resourceId: string | null;
}

export function formatAttachedResourceType({ resourceType }: AttachedResource): string {
  return RESOURCE_TYPE_LABELS[resourceType ?? ''] ?? formatValue(resourceType);
}

/** The attached resource, linked where Playground has a page for it. */
export function AttachedResourceLink({ resource }: { resource: AttachedResource }) {
  const { resourceType, resourceId } = resource;
  if (resourceType === VPC_RESOURCE_TYPE) return <VpcLink vpcId={resourceId} />;
  if (resourceType === VPN_RESOURCE_TYPE) {
    return <ResourceLink paths={vpnConnectionPaths} id={resourceId} />;
  }
  return <>{formatValue(resourceId)}</>;
}
