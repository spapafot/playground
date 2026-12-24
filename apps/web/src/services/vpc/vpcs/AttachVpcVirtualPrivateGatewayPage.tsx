import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { EditResourceForm } from '../components/EditResourceForm';
import { isGone } from '../components/gone-resource';
import { LookupSelect } from '../components/LookupSelect';
import { VirtualPrivateGatewayLink } from '../components/network-links';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import {
  useAttachVirtualPrivateGateway,
  useVirtualPrivateGateways,
} from '../virtual-private-gateways/virtual-private-gateways-queries';
import { formatIdWithName } from '../vpc-format';
import { virtualPrivateGatewayPaths, vpcPaths } from '../vpc-paths';
import { useVpc } from './vpcs-queries';

const ATTACH_VGW_TITLE = 'Attach virtual private gateway';
const GATEWAY_CONTROL_ID = 'vpc-attach-virtual-private-gateway';

function AttachForm({ vpcId }: { vpcId: string }) {
  const gateways = useVirtualPrivateGateways();
  const [gatewayId, setGatewayId] = useState<string | null>(null);
  const attached = gateways.data?.find((gateway) => gateway.vpcId === vpcId);
  const options = (gateways.data ?? [])
    .filter((gateway) => gateway.vpcId === null && !isGone(gateway))
    .map(({ virtualPrivateGatewayId, name }) => ({
      value: virtualPrivateGatewayId,
      label: formatIdWithName(virtualPrivateGatewayId, name),
    }));
  return (
    <EditResourceForm
      flashId={`vpc-attach-gateway-${vpcId}`}
      update={useAttachVirtualPrivateGateway()}
      toInput={() => (gatewayId && !attached ? { gatewayId, vpcId } : null)}
      successText={`Virtual private gateway ${gatewayId} was attached to ${vpcId}.`}
      failureHeader={`Failed to attach ${gatewayId}`}
      returnPath={vpcPaths.vpc(vpcId)}
      submitLabel={ATTACH_VGW_TITLE}
    >
      {(showErrors) =>
        attached ? (
          <Alert type="info" header="This VPC already has a virtual private gateway">
            <VirtualPrivateGatewayLink gatewayId={attached.virtualPrivateGatewayId} /> is attached
            to {vpcId}. A VPC can have one virtual private gateway.
          </Alert>
        ) : (
          <Container header={<Header variant="h2">VPC {vpcId}</Header>}>
            <FormField
              label="Virtual private gateway"
              controlId={GATEWAY_CONTROL_ID}
              errorText={showErrors && !gatewayId ? 'Select a virtual private gateway.' : undefined}
              constraintText={
                <span>
                  Only detached virtual private gateways are listed.{' '}
                  <RouterLink href={virtualPrivateGatewayPaths.create()}>
                    Create virtual private gateway
                  </RouterLink>
                </span>
              }
            >
              <LookupSelect
                controlId={GATEWAY_CONTROL_ID}
                lookup={gateways}
                options={options}
                selectedValue={gatewayId}
                onChange={setGatewayId}
                resourceLabel="virtual private gateways"
                placeholder="Select a virtual private gateway"
                empty="No detached virtual private gateways"
              />
            </FormField>
          </Container>
        )
      }
    </EditResourceForm>
  );
}

/** Attach virtual private gateway, opened from a VPC. */
export function AttachVpcVirtualPrivateGatewayPage() {
  const { vpcId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={vpcId}
      heading={ATTACH_VGW_TITLE}
      resourceType="VPC"
      query={useVpc(vpcId)}
      listHref={vpcPaths.vpcs}
      listTitle="Your VPCs"
    >
      {() => <AttachForm vpcId={vpcId} />}
    </ResourceDetailLayout>
  );
}
