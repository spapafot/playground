import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useSubnets } from '../../../ec2/shared/network-queries';
import { rdsPaths } from '../../rds-paths';
import { DeleteGroupsModal } from '../components/DeleteGroupsModal';
import { GroupTabs } from '../components/GroupTabs';
import { formatValue } from '../groups-format';
import { useDeleteSubnetGroup, useSubnetGroup } from '../groups-queries';
import type { SubnetGroup } from '../groups-types';
import { SubnetGroupNotFound } from './SubnetGroupNotFound';

// The emulator answers "IPV4"; the console writes network types as "IPv4" and "Dual-stack"
const NETWORK_TYPE_LABELS: Record<string, string> = { IPV4: 'IPv4', DUAL: 'Dual-stack' };

const DEFAULT_SUBNET_GROUP_NAME = 'default';

function SubnetsTable({ group }: { group: SubnetGroup }) {
  const ec2Subnets = useSubnets(group.vpcId ?? undefined);
  const byId = new Map((ec2Subnets.data ?? []).map((subnet) => [subnet.subnetId, subnet]));

  return (
    <Table
      variant="container"
      items={group.subnets}
      trackBy="id"
      columnDefinitions={[
        {
          id: 'zone',
          header: 'Availability zone',
          cell: (subnet) => formatValue(subnet.availabilityZone),
        },
        {
          id: 'name',
          header: 'Subnet name',
          cell: (subnet) => formatValue(byId.get(subnet.id)?.name),
        },
        { id: 'id', header: 'Subnet ID', cell: (subnet) => subnet.id },
        {
          id: 'cidr',
          header: 'CIDR block',
          cell: (subnet) => formatValue(byId.get(subnet.id)?.cidrBlock),
        },
        { id: 'status', header: 'Status', cell: (subnet) => formatValue(subnet.status) },
      ]}
      ariaLabels={{ tableLabel: 'Subnets' }}
      header={<Header counter={`(${group.subnets.length})`}>Subnets</Header>}
      empty="No subnets"
    />
  );
}

/** Built without a capture, from console conventions. */
export function SubnetGroupDetailsPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const group = useSubnetGroup(name);
  const deleteSubnetGroup = useDeleteSubnetGroup();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  if (group.isPending) return <LoadingState text="Loading subnet group" />;
  if (isNotFound(group.error)) return <SubnetGroupNotFound name={name} />;
  if (group.error) {
    return (
      <ResourceErrorAlert
        error={group.error}
        resourceLabel="subnet group"
        onRetry={() => void group.refetch()}
      />
    );
  }
  const details = group.data;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => setIsDeleteOpen(true)}>Delete</Button>
            <Button variant="primary" onClick={() => navigate(rdsPaths.editSubnetGroup(name))}>
              Edit
            </Button>
          </SpaceBetween>
        }
      >
        {details.name}
      </Header>
      <Container header={<Header variant="h2">Subnet group details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Name', value: details.name },
            { label: 'Description', value: formatValue(details.description) },
            { label: 'VPC', value: formatValue(details.vpcId) },
            { label: 'Status', value: formatValue(details.status) },
            {
              label: 'ARN',
              value: details.arn ? <CopyableValue label="ARN" value={details.arn} /> : EMPTY_VALUE,
            },
            {
              label: 'Supported network types',
              value:
                details.supportedNetworkTypes
                  .map((type) => NETWORK_TYPE_LABELS[type] ?? type)
                  .join(', ') || EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      <GroupTabs
        group={details}
        isDefault={details.name === DEFAULT_SUBNET_GROUP_NAME}
        contentLabel="Subnets"
        content={<SubnetsTable group={details} />}
        noTagsText="This subnet group has no tags."
      />
      {isDeleteOpen && (
        <DeleteGroupsModal
          resourceLabel="DB subnet group"
          groups={[details]}
          nameOf={(subnetGroup) => subnetGroup.name}
          deleteGroup={(subnetGroup) => deleteSubnetGroup.mutateAsync(subnetGroup.name)}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={(deleted) => {
            if (deleted.length > 0) navigate(rdsPaths.subnetGroups);
          }}
        />
      )}
    </SpaceBetween>
  );
}
