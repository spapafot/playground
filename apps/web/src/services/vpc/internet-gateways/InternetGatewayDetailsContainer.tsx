import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { Ec2StateIndicator } from '../../ec2/components/Ec2StateIndicator';
import { MISSING_VALUE } from '../../ec2/ec2-format';
import { VpcLink } from '../components/network-links';
import type { InternetGatewaySummary } from './internet-gateways-api';

const DETAILS_COLUMNS = 4;

/** The "Details" of an internet gateway, on its page and in the list's split panel. */
export function InternetGatewayDetailsContainer({
  internetGateway,
}: {
  internetGateway: InternetGatewaySummary;
}) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={DETAILS_COLUMNS}
        items={[
          {
            label: 'Internet gateway ID',
            value: (
              <CopyableValue
                label="Internet gateway ID"
                value={internetGateway.internetGatewayId}
              />
            ),
          },
          { label: 'State', value: <Ec2StateIndicator state={internetGateway.state} /> },
          { label: 'VPC ID', value: <VpcLink vpcId={internetGateway.vpcId} /> },
          {
            label: 'Owner',
            value: internetGateway.ownerId ? (
              <CopyableValue label="Owner" value={internetGateway.ownerId} />
            ) : (
              MISSING_VALUE
            ),
          },
        ]}
      />
    </Container>
  );
}
