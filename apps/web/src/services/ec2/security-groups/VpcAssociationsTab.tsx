import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { ResourceTable } from '../../../components/ResourceTable';
import { VpcLink } from '../../vpc/components/network-links';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatValue } from '../ec2-format';
import { useVpcAssociations } from './security-groups-queries';
import type { SecurityGroupSummary, VpcAssociation } from './security-group-types';
import { VpcAssociationModal, type VpcAssociationChange } from './VpcAssociationModal';

/** Every VPC has one; EC2 reserves the name. */
const DEFAULT_GROUP_NAME = 'default';

const COLUMNS: TableProps.ColumnDefinition<VpcAssociation>[] = [
  {
    id: 'vpcId',
    header: 'VPC ID',
    cell: (association) => <VpcLink vpcId={association.vpcId} />,
    sortingField: 'vpcId',
    isRowHeader: true,
  },
  { id: 'owner', header: 'VPC owner ID', cell: (item) => formatValue(item.vpcOwnerId) },
  {
    id: 'state',
    header: 'Status',
    cell: (association) => <Ec2StateIndicator state={association.state} />,
    sortingField: 'state',
  },
  { id: 'reason', header: 'Status reason', cell: (item) => formatValue(item.stateReason) },
];

/** The other VPCs whose resources can use the security group. */
export function VpcAssociationsTab({ group }: { group: SecurityGroupSummary }) {
  const associations = useVpcAssociations(group.groupId);
  const [change, setChange] = useState<VpcAssociationChange | null>(null);
  const isDefaultGroup = group.groupName === DEFAULT_GROUP_NAME;

  return (
    <>
      <ResourceTable
        title="VPC associations"
        variant="container"
        description={
          isDefaultGroup
            ? 'A default security group cannot be associated with another VPC.'
            : 'Resources in these VPCs can use this security group too.'
        }
        query={associations}
        columnDefinitions={COLUMNS}
        getKey={(association) => association.vpcId}
        getName={(association) => association.vpcId}
        getSearchTexts={(association) => [association.vpcId, association.state ?? '']}
        emptyTitle="No VPC associations"
        emptyDescription="Only the resources in the VPC of this security group can use it."
        renderActions={() => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!associations.data?.length} onClick={() => setChange('disassociate')}>
              Disassociate VPC
            </Button>
            <Button disabled={isDefaultGroup} onClick={() => setChange('associate')}>
              Associate VPC
            </Button>
          </SpaceBetween>
        )}
      />
      {change && (
        <VpcAssociationModal
          group={group}
          change={change}
          associations={associations.data ?? []}
          onDismiss={() => setChange(null)}
        />
      )}
    </>
  );
}
