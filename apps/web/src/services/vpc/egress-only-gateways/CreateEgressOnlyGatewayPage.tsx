import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { VpcField } from '../components/VpcField';
import { egressOnlyGatewayPaths, VPC_SEARCH_PARAMS } from '../vpc-paths';
import { useCreateEgressOnlyGateway } from './egress-only-gateways-queries';

export function CreateEgressOnlyGatewayPage() {
  const [searchParams] = useSearchParams();
  const [vpcId, setVpcId] = useState(searchParams.get(VPC_SEARCH_PARAMS.vpcId));
  return (
    <CreateResourceForm
      resourceType="egress-only internet gateway"
      description="An egress-only internet gateway lets instances start IPv6 connections to the internet, and blocks the connections that start there."
      paths={egressOnlyGatewayPaths}
      namePlaceholder="my-egress-only-igw-01"
      creation={useCreateEgressOnlyGateway()}
      toSettings={() => (vpcId ? { vpcId } : null)}
      getId={(gateway) => gateway.egressOnlyInternetGatewayId}
    >
      {(showErrors) => (
        <VpcField
          controlId="egress-only-gateway-vpc"
          description="The VPC to create the egress-only internet gateway in."
          vpcId={vpcId}
          errorText={showErrors && !vpcId ? 'Select a VPC.' : undefined}
          onChange={setVpcId}
        />
      )}
    </CreateResourceForm>
  );
}
