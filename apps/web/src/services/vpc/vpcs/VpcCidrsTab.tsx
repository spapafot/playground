import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { BlocksTable } from '../components/BlocksTable';
import { vpcPaths } from '../vpc-paths';
import {
  IPV4_CIDR_COLUMNS,
  IPV4_CIDRS_EMPTY,
  IPV6_CIDR_COLUMNS,
  IPV6_CIDRS_EMPTY,
} from './vpc-cidr-columns';
import type { VpcSummary } from './vpcs-types';

/** The CIDRs tab of VPC details. */
export function VpcCidrsTab({ vpc }: { vpc: VpcSummary }) {
  const navigate = useNavigate();
  return (
    <SpaceBetween size="l">
      <BlocksTable
        title="IPv4 CIDRs"
        blocks={vpc.ipv4CidrBlocks}
        columns={IPV4_CIDR_COLUMNS}
        getKey={(block) => block.associationId}
        {...IPV4_CIDRS_EMPTY}
        actions={
          <Button onClick={() => navigate(vpcPaths.editVpcCidrs(vpc.vpcId))}>Edit CIDRs</Button>
        }
      />
      <BlocksTable
        title="IPv6 CIDRs"
        blocks={vpc.ipv6CidrBlocks}
        columns={IPV6_CIDR_COLUMNS}
        getKey={(block) => block.associationId}
        {...IPV6_CIDRS_EMPTY}
      />
    </SpaceBetween>
  );
}
