import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { useVpcs } from '../../ec2/shared/network-queries';
import { cidrsOverlap, parseIpv4Cidr } from '../components/cidr';
import { CreateResourceForm } from '../components/CreateResourceForm';
import { VpcField } from '../components/VpcField';
import { peeringConnectionPaths, VPC_SEARCH_PARAMS } from '../vpc-paths';
import { useCreatePeeringConnection } from './peering-connections-queries';

const SAME_VPC_ERROR = 'Choose two different VPCs.';

/** The primary blocks only; the API checks the other blocks of the VPCs too. */
function doBlocksOverlap(first: string | null | undefined, second: string | null | undefined) {
  const firstBlock = parseIpv4Cidr(first ?? '');
  const secondBlock = parseIpv4Cidr(second ?? '');
  return firstBlock !== null && secondBlock !== null && cidrsOverlap(firstBlock, secondBlock);
}

export function CreatePeeringConnectionPage() {
  const [searchParams] = useSearchParams();
  const vpcs = useVpcs();
  const [requesterVpcId, setRequesterVpcId] = useState(searchParams.get(VPC_SEARCH_PARAMS.vpcId));
  const [accepterVpcId, setAccepterVpcId] = useState<string | null>(null);

  function getAccepterError(): string | undefined {
    if (!accepterVpcId) return 'Select a VPC (Accepter).';
    if (accepterVpcId === requesterVpcId) return SAME_VPC_ERROR;
    const blockOf = (vpcId: string | null) =>
      vpcs.data?.find((vpc) => vpc.vpcId === vpcId)?.cidrBlock;
    return doBlocksOverlap(blockOf(requesterVpcId), blockOf(accepterVpcId))
      ? 'The CIDR blocks of the VPCs overlap. Choose VPCs without a common address range.'
      : undefined;
  }

  const accepterError = getAccepterError();
  return (
    <CreateResourceForm
      resourceType="peering connection"
      description="A VPC peering connection routes traffic between two VPCs with private addresses. Both VPCs are in this account and Region."
      paths={peeringConnectionPaths}
      namePlaceholder="my-pc-01"
      creation={useCreatePeeringConnection()}
      toSettings={() =>
        requesterVpcId && accepterVpcId && !accepterError ? { requesterVpcId, accepterVpcId } : null
      }
      getId={(connection) => connection.peeringConnectionId}
    >
      {(showErrors) => [
        <VpcField
          key="requester"
          label="VPC ID (Requester)"
          controlId="peering-requester-vpc"
          description="The VPC that sends the request."
          vpcId={requesterVpcId}
          errorText={showErrors && !requesterVpcId ? 'Select a VPC (Requester).' : undefined}
          onChange={setRequesterVpcId}
        />,
        <VpcField
          key="accepter"
          label="VPC ID (Accepter)"
          controlId="peering-accepter-vpc"
          description="The VPC to peer with. Accept the request afterwards."
          vpcId={accepterVpcId}
          errorText={showErrors ? accepterError : undefined}
          onChange={setAccepterVpcId}
        />,
      ]}
    </CreateResourceForm>
  );
}
