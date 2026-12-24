import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import {
  dhcpOptionSetPaths,
  encryptionControlPaths,
  networkAclPaths,
  type ResourcePaths,
  virtualPrivateGatewayPaths,
  vpcPaths,
} from '../vpc-paths';

const MISSING_VALUE = '-';

interface VpcLinkProps {
  vpcId: string | null | undefined;
}

interface SubnetLinkProps {
  subnetId: string | null | undefined;
}

interface CopyableLinkProps {
  /** Name of the value for the copy button, "VPC ID" or "Subnet ID" by default. */
  label?: string;
}

/** A VPC ID as a link to its VPC page, or "-". Other services (EC2) use it too. */
export function VpcLink({ vpcId }: VpcLinkProps) {
  if (!vpcId) return <>{MISSING_VALUE}</>;
  return <RouterLink href={vpcPaths.vpc(vpcId)}>{vpcId}</RouterLink>;
}

/** A subnet ID as a link to its subnet page, or "-". Other services (EC2) use it too. */
export function SubnetLink({ subnetId }: SubnetLinkProps) {
  if (!subnetId) return <>{MISSING_VALUE}</>;
  return <RouterLink href={vpcPaths.subnet(subnetId)}>{subnetId}</RouterLink>;
}

/** A network ACL ID as a link to its page, or "-". */
export function NetworkAclLink({ networkAclId }: { networkAclId: string | null | undefined }) {
  if (!networkAclId) return <>{MISSING_VALUE}</>;
  return <RouterLink href={networkAclPaths.details(networkAclId)}>{networkAclId}</RouterLink>;
}

interface ResourceLinkProps {
  paths: ResourcePaths;
  id: string | null | undefined;
}

/** The ID of a resource of any area as a link to its details page, or "-". */
export function ResourceLink({ paths, id }: ResourceLinkProps) {
  if (!id) return <>{MISSING_VALUE}</>;
  return <RouterLink href={paths.details(id)}>{id}</RouterLink>;
}

/** A virtual private gateway ID as a link to its page. */
export function VirtualPrivateGatewayLink({ gatewayId }: { gatewayId: string }) {
  return <RouterLink href={virtualPrivateGatewayPaths.details(gatewayId)}>{gatewayId}</RouterLink>;
}

/** A VPC encryption control ID as a link to its page, or "-". */
export function EncryptionControlLink({ controlId }: { controlId: string | null | undefined }) {
  if (!controlId) return <>{MISSING_VALUE}</>;
  return <RouterLink href={encryptionControlPaths.details(controlId)}>{controlId}</RouterLink>;
}

/** EC2's word for a VPC without a DHCP option set. */
export const NO_DHCP_OPTION_SET = 'default';
export const NO_DHCP_OPTION_SET_LABEL = 'No DHCP option set';

/** A DHCP option set ID as a link to its page. */
export function DhcpOptionSetLink({ dhcpOptionsId }: { dhcpOptionsId: string | null }) {
  if (!dhcpOptionsId) return <>{MISSING_VALUE}</>;
  if (dhcpOptionsId === NO_DHCP_OPTION_SET) return <>{NO_DHCP_OPTION_SET_LABEL}</>;
  return <RouterLink href={dhcpOptionSetPaths.details(dhcpOptionsId)}>{dhcpOptionsId}</RouterLink>;
}

/** VpcLink with a copy button, for key-value pairs that copy their value. */
export function CopyableVpcLink({ vpcId, label = 'VPC ID' }: VpcLinkProps & CopyableLinkProps) {
  if (!vpcId) return <>{MISSING_VALUE}</>;
  return (
    <CopyableValue label={label} value={vpcId}>
      <VpcLink vpcId={vpcId} />
    </CopyableValue>
  );
}

/** SubnetLink with a copy button, for key-value pairs that copy their value. */
export function CopyableSubnetLink({
  subnetId,
  label = 'Subnet ID',
}: SubnetLinkProps & CopyableLinkProps) {
  if (!subnetId) return <>{MISSING_VALUE}</>;
  return (
    <CopyableValue label={label} value={subnetId}>
      <SubnetLink subnetId={subnetId} />
    </CopyableValue>
  );
}
