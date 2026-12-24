import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { RouterLink } from '../../../components/RouterLink';
import { MISSING_VALUE } from '../../ec2/ec2-format';
import { SubnetLink } from '../components/network-links';
import { formatIdWithName, formatYesNo } from '../vpc-format';
import { vpcPaths } from '../vpc-paths';
import { EdgeGatewayLink } from './edge-gateways';
import type { RouteTableSummary, SubnetAssociation } from './route-table-types';

const DETAILS_COLUMNS = 3;
/** From three subnets on, the list column shows the count instead of the IDs (convention). */
const LIST_IDS_UP_TO = 2;

/** "-", the subnet IDs, or "<n> subnets", for the list column. */
export function formatExplicitAssociations(associations: readonly SubnetAssociation[]): string {
  if (associations.length === 0) return MISSING_VALUE;
  if (associations.length > LIST_IDS_UP_TO) return `${associations.length} subnets`;
  return associations.map((association) => association.subnetId).join(', ');
}

function column(items: KeyValuePairsProps.Pair[]): KeyValuePairsProps.Group {
  return { type: 'group', items };
}

/** The "Details" of a route table, on its page and in the list's split panel. */
export function RouteTableDetailsContainer({ routeTable }: { routeTable: RouteTableSummary }) {
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Route table details" />}>
          Details
        </Header>
      }
    >
      <KeyValuePairs
        columns={DETAILS_COLUMNS}
        items={[
          column([
            {
              label: 'Route table ID',
              value: <CopyableValue label="Route table ID" value={routeTable.routeTableId} />,
            },
            {
              label: 'VPC',
              value: routeTable.vpcId ? (
                <RouterLink href={vpcPaths.vpc(routeTable.vpcId)}>
                  {formatIdWithName(routeTable.vpcId, routeTable.vpcName)}
                </RouterLink>
              ) : (
                MISSING_VALUE
              ),
            },
          ]),
          column([
            // The capture copies Main too
            {
              label: 'Main',
              value: <CopyableValue label="Main" value={formatYesNo(routeTable.main)} />,
            },
            {
              label: 'Owner ID',
              value: routeTable.ownerId ? (
                <CopyableValue label="Owner ID" value={routeTable.ownerId} />
              ) : (
                MISSING_VALUE
              ),
            },
          ]),
          column([
            {
              label: 'Explicit subnet associations',
              value:
                routeTable.subnetAssociations.length > 0 ? (
                  <SpaceBetween size="xxs">
                    {routeTable.subnetAssociations.map((association) => (
                      <SubnetLink key={association.subnetId} subnetId={association.subnetId} />
                    ))}
                  </SpaceBetween>
                ) : (
                  MISSING_VALUE
                ),
            },
            {
              label: 'Edge associations',
              value:
                routeTable.edgeAssociations.length > 0 ? (
                  <SpaceBetween size="xxs">
                    {routeTable.edgeAssociations.map(({ gatewayId }) => (
                      <EdgeGatewayLink key={gatewayId} gatewayId={gatewayId} />
                    ))}
                  </SpaceBetween>
                ) : (
                  MISSING_VALUE
                ),
            },
          ]),
        ]}
      />
    </Container>
  );
}
