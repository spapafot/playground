import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { networkAclPaths, vpcPaths } from '../vpc-paths';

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
