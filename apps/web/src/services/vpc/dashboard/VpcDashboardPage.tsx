import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import { useNavigate } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { ec2Paths } from '../../ec2/ec2-paths';
import { INSTANCE_STATE_FILTER_KEY } from '../../ec2/instances/instance-columns';
import { filteredListPath } from '../../ec2/instances/url-filter-query';
import {
  customerGatewayPaths,
  dhcpOptionSetPaths,
  egressOnlyGatewayPaths,
  endpointPaths,
  endpointServicePaths,
  natGatewayPaths,
  networkAclPaths,
  peeringConnectionPaths,
  virtualPrivateGatewayPaths,
  vpnConnectionPaths,
  vpcPaths,
} from '../vpc-paths';
import type { VpcDashboardResources } from './dashboard-api';
import { useDashboardResources } from './dashboard-queries';

/** The region's short name on each card, as the console shows "Frankfurt" for eu-central-1. */
const REGION_SHORT_NAME = 'N. Virginia';

const RUNNING_INSTANCES_PATH = filteredListPath(ec2Paths.instances, {
  [INSTANCE_STATE_FILTER_KEY]: 'running',
});

/** The captured cards in their order, keeping those with a Playground page. */
const CARDS: ReadonlyArray<{ key: keyof VpcDashboardResources; title: string; href: string }> = [
  { key: 'vpcs', title: 'VPCs', href: vpcPaths.vpcs },
  { key: 'subnets', title: 'Subnets', href: vpcPaths.subnets },
  { key: 'routeTables', title: 'Route Tables', href: vpcPaths.routeTables },
  { key: 'internetGateways', title: 'Internet Gateways', href: vpcPaths.internetGateways },
  {
    key: 'egressOnlyInternetGateways',
    title: 'Egress-only Internet Gateways',
    href: egressOnlyGatewayPaths.list,
  },
  { key: 'dhcpOptionSets', title: 'DHCP option sets', href: dhcpOptionSetPaths.list },
  { key: 'elasticIps', title: 'Elastic IPs', href: ec2Paths.elasticIps },
  { key: 'endpoints', title: 'Endpoints', href: endpointPaths.list },
  {
    key: 'instanceConnectEndpoints',
    title: 'Instance Connect Endpoints',
    href: endpointPaths.list,
  },
  { key: 'endpointServices', title: 'Endpoint Services', href: endpointServicePaths.list },
  { key: 'natGateways', title: 'NAT Gateways', href: natGatewayPaths.list },
  {
    key: 'peeringConnections',
    title: 'VPC Peering Connections',
    href: peeringConnectionPaths.list,
  },
  { key: 'networkAcls', title: 'Network ACLs', href: networkAclPaths.list },
  { key: 'securityGroups', title: 'Security Groups', href: ec2Paths.securityGroups },
  { key: 'customerGateways', title: 'Customer Gateways', href: customerGatewayPaths.list },
  {
    key: 'virtualPrivateGateways',
    title: 'Virtual Private Gateways',
    href: virtualPrivateGatewayPaths.list,
  },
  {
    key: 'vpnConnections',
    title: 'Site-to-Site VPN Connections',
    href: vpnConnectionPaths.list,
  },
  { key: 'runningInstances', title: 'Running Instances', href: RUNNING_INSTANCES_PATH },
];

interface ResourceCardProps {
  title: string;
  href: string;
  count: number | undefined;
}

function ResourceCard({ title, href, count }: ResourceCardProps) {
  return (
    <Container>
      <SpaceBetween size="xxs">
        <Box variant="h3" padding="n">
          <RouterLink href={href}>{title}</RouterLink>
        </Box>
        <Box>
          {REGION_SHORT_NAME}
          <Box float="right">
            {count === undefined ? (
              <Spinner />
            ) : (
              <RouterLink href={href} ariaLabel={`${count} ${title}`}>
                {count}
              </RouterLink>
            )}
          </Box>
        </Box>
      </SpaceBetween>
    </Container>
  );
}

function ResourcesByRegion() {
  const resources = useDashboardResources();
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="You are using the following Amazon VPC resources"
          actions={
            <Button
              iconName="refresh"
              loading={resources.isFetching}
              onClick={() => void resources.refetch()}
            >
              Refresh Resources
            </Button>
          }
        >
          Resources by Region
        </Header>
      }
    >
      {resources.error ? (
        <ResourceErrorAlert
          error={resources.error}
          resourceLabel="VPC resources"
          onRetry={() => void resources.refetch()}
        />
      ) : (
        <Grid gridDefinition={CARDS.map(() => ({ colspan: { default: 12, xs: 6, m: 4 } }))}>
          {CARDS.map((card) => (
            <ResourceCard
              key={card.key}
              title={card.title}
              href={card.href}
              count={resources.data?.[card.key]}
            />
          ))}
        </Grid>
      )}
    </Container>
  );
}

export function VpcDashboardPage() {
  const navigate = useNavigate();
  return (
    <SpaceBetween size="l">
      <SpaceBetween size="xs">
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="primary" onClick={() => navigate(vpcPaths.createVpc())}>
            Create VPC
          </Button>
          <Button onClick={() => navigate(ec2Paths.launchInstance())}>Launch EC2 Instances</Button>
        </SpaceBetween>
        <Box variant="small">Note: Your Instances will launch in the US East region.</Box>
      </SpaceBetween>
      <ResourcesByRegion />
    </SpaceBetween>
  );
}
