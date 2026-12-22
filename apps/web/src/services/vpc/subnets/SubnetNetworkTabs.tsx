import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { NetworkAclRulesTable } from '../network-acls/NetworkAclRulesTable';
import { useNetworkAcl } from '../network-acls/network-acls-queries';
import { RouteTarget } from '../route-tables/route-display';
import { useRouteTable } from '../route-tables/route-tables-queries';
import { formatIdWithName } from '../vpc-format';
import { networkAclPaths, vpcPaths } from '../vpc-paths';
import type { SubnetSummary } from './subnet-types';

interface LookupStatusProps {
  query: { error: ApiError | null; isPending: boolean; refetch: () => Promise<unknown> };
  resourceLabel: string;
}

/** The error or loading state of what a tab reads, or nothing once it has loaded. */
function LookupStatus({ query, resourceLabel }: LookupStatusProps) {
  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel={resourceLabel}
        onRetry={() => void query.refetch()}
      />
    );
  }
  return query.isPending ? <LoadingState text={`Loading ${resourceLabel}`} /> : null;
}

/** The Route table tab: the table that decides the subnet's traffic and its routes. */
export function SubnetRouteTableTab({ subnet }: { subnet: SubnetSummary }) {
  const navigate = useNavigate();
  const routeTable = useRouteTable(subnet.routeTableId ?? '');
  if (!routeTable.data) return <LookupStatus query={routeTable} resourceLabel="route table" />;
  const { routeTableId, name, routes } = routeTable.data;
  return (
    <Table
      items={routes}
      trackBy="destination"
      columnDefinitions={[
        {
          id: 'destination',
          header: 'Destination',
          cell: (route) => route.destination,
          isRowHeader: true,
        },
        { id: 'target', header: 'Target', cell: (route) => <RouteTarget route={route} /> },
      ]}
      header={
        <Header
          variant="h2"
          description={`Routes (${routes.length})`}
          actions={
            <Button onClick={() => navigate(vpcPaths.editSubnetRouteTable(subnet.subnetId))}>
              Edit route table association
            </Button>
          }
        >
          Route table:{' '}
          <RouterLink href={vpcPaths.routeTable(routeTableId)} fontSize="inherit">
            {formatIdWithName(routeTableId, name)}
          </RouterLink>
        </Header>
      }
      empty={<EmptyState title="No routes" description="This route table has no routes." />}
    />
  );
}

/** The Network ACL tab: the subnet's ACL and its rules. */
export function SubnetNetworkAclTab({ subnet }: { subnet: SubnetSummary }) {
  const navigate = useNavigate();
  const networkAcl = useNetworkAcl(subnet.networkAclId ?? '');
  if (!networkAcl.data) return <LookupStatus query={networkAcl} resourceLabel="network ACL" />;
  const { networkAclId, name, inboundRules, outboundRules } = networkAcl.data;
  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <Button onClick={() => navigate(vpcPaths.editSubnetNetworkAcl(subnet.subnetId))}>
                Edit network ACL association
              </Button>
            }
          >
            Network ACL
          </Header>
        }
      >
        <RouterLink href={networkAclPaths.details(networkAclId)}>
          {formatIdWithName(networkAclId, name)}
        </RouterLink>
      </Container>
      <NetworkAclRulesTable direction="inbound" rules={inboundRules} />
      <NetworkAclRulesTable direction="outbound" rules={outboundRules} />
    </SpaceBetween>
  );
}
