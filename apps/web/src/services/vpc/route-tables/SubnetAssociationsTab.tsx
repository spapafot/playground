import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { formatValue } from '../../ec2/ec2-format';
import { SubnetLink } from '../components/network-links';
import { vpcPaths } from '../vpc-paths';
import type { RouteTableDetail, RouteTableSubnet } from './route-table-types';

const COLUMNS: TableProps.ColumnDefinition<RouteTableSubnet>[] = [
  { id: 'name', header: 'Name', cell: (subnet) => formatValue(subnet.name) },
  {
    id: 'subnetId',
    header: 'Subnet ID',
    cell: (subnet) => <SubnetLink subnetId={subnet.subnetId} />,
    isRowHeader: true,
  },
  { id: 'cidrBlock', header: 'IPv4 CIDR', cell: (subnet) => formatValue(subnet.cidrBlock) },
];

/**
 * The Subnet associations tab: the explicit associations, and on the main route table the
 * subnets that use it because they have none.
 */
export function SubnetAssociationsTab({ routeTable }: { routeTable: RouteTableDetail }) {
  const navigate = useNavigate();
  return (
    <SpaceBetween size="l">
      <Table
        items={routeTable.explicitSubnets}
        trackBy="subnetId"
        columnDefinitions={COLUMNS}
        ariaLabels={{ tableLabel: 'Explicit subnet associations' }}
        header={
          <Header
            counter={`(${routeTable.explicitSubnets.length})`}
            actions={
              <Button
                onClick={() => navigate(vpcPaths.editSubnetAssociations(routeTable.routeTableId))}
              >
                Edit subnet associations
              </Button>
            }
          >
            Explicit subnet associations
          </Header>
        }
        empty={
          <EmptyState
            title="No subnet associations"
            description="You do not have any subnet associations."
          />
        }
      />
      {routeTable.main && (
        <Table
          items={routeTable.implicitSubnets}
          trackBy="subnetId"
          columnDefinitions={COLUMNS}
          ariaLabels={{ tableLabel: 'Subnets without explicit associations' }}
          header={
            <Header
              counter={`(${routeTable.implicitSubnets.length})`}
              description="The following subnets have not been explicitly associated with any route tables and are therefore associated with the main route table:"
            >
              Subnets without explicit associations
            </Header>
          }
          empty={
            <EmptyState
              title="No subnets"
              description="Every subnet of this VPC has an explicit association."
            />
          }
        />
      )}
    </SpaceBetween>
  );
}
