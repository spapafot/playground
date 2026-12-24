import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { toVpcOption } from '../../ec2/components/VpcSelect';
import { useVpcs } from '../../ec2/shared/network-queries';
import { EditResourceForm } from '../components/EditResourceForm';
import { LookupSelect } from '../components/LookupSelect';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { virtualPrivateGatewayPaths } from '../vpc-paths';
import { ATTACH_TITLE } from './virtual-private-gateway-pages';
import type { VirtualPrivateGatewaySummary } from './virtual-private-gateways-api';
import {
  useAttachVirtualPrivateGateway,
  useVirtualPrivateGateway,
  useVirtualPrivateGateways,
} from './virtual-private-gateways-queries';

const VPC_CONTROL_ID = 'attach-virtual-private-gateway-vpc';

function AttachForm({ gateway }: { gateway: VirtualPrivateGatewaySummary }) {
  const { virtualPrivateGatewayId: gatewayId } = gateway;
  const vpcs = useVpcs();
  const gateways = useVirtualPrivateGateways();
  const [vpcId, setVpcId] = useState<string | null>(null);
  const takenVpcIds = new Set(gateways.data?.map((other) => other.vpcId));
  const options = (vpcs.data ?? []).filter((vpc) => !takenVpcIds.has(vpc.vpcId)).map(toVpcOption);
  return (
    <EditResourceForm
      flashId={`vpc-attach-${gatewayId}`}
      update={useAttachVirtualPrivateGateway()}
      toInput={() => (vpcId ? { gatewayId, vpcId } : null)}
      successText={`Virtual private gateway ${gatewayId} was attached to ${vpcId}.`}
      failureHeader={`Failed to attach ${gatewayId}`}
      returnPath={virtualPrivateGatewayPaths.details(gatewayId)}
      submitLabel="Attach virtual private gateway"
    >
      {(showErrors) => (
        <Container header={<Header variant="h2">VPC</Header>}>
          <FormField
            label="Available VPCs"
            description="Attach the virtual private gateway to this VPC."
            constraintText="A VPC can have one virtual private gateway, so the VPCs that have one are not listed."
            controlId={VPC_CONTROL_ID}
            errorText={showErrors && !vpcId ? 'Select a VPC.' : undefined}
          >
            <LookupSelect
              controlId={VPC_CONTROL_ID}
              lookup={gateways.error || gateways.isPending ? gateways : vpcs}
              options={options}
              selectedValue={vpcId}
              onChange={setVpcId}
              resourceLabel="VPCs"
              placeholder="Select a VPC"
              empty="No VPCs without a virtual private gateway"
            />
          </FormField>
        </Container>
      )}
    </EditResourceForm>
  );
}

export function AttachVirtualPrivateGatewayPage() {
  const { virtualPrivateGatewayId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={virtualPrivateGatewayId}
      heading={ATTACH_TITLE}
      resourceType="virtual private gateway"
      query={useVirtualPrivateGateway(virtualPrivateGatewayId)}
      listHref={virtualPrivateGatewayPaths.list}
      listTitle="Virtual private gateways"
    >
      {(gateway) => <AttachForm gateway={gateway} />}
    </ResourceDetailLayout>
  );
}
