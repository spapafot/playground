import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatValue } from '../../ec2/ec2-format';
import { DetailTabs } from '../components/DetailTabs';
import { EmulatorLimitAlert } from '../components/EmulatorLimitAlert';
import { CopyableVpcLink, SubnetLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { TagsTab } from '../components/TagsTab';
import { useVpcSubnets } from '../subnets/subnets-queries';
import { formatAvailabilityZone, formatYesNo } from '../vpc-format';
import { networkAclPaths } from '../vpc-paths';
import { useNetworkAclActions } from './network-acl-actions';
import { formatSubnetCount } from './network-acl-format';
import { EDIT_RULES_PAGES, EDIT_SUBNETS_PAGE } from './network-acl-pages';
import { NetworkAclRulesTable } from './NetworkAclRulesTable';
import type { NetworkAclRuleDirection, NetworkAclSummary } from './network-acls-api';
import { useNetworkAcl } from './network-acls-queries';

const DETAILS_COLUMNS = 3;

function DetailsContainer({ networkAcl }: { networkAcl: NetworkAclSummary }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={DETAILS_COLUMNS}
        items={[
          {
            label: 'Network ACL ID',
            value: <CopyableValue label="Network ACL ID" value={networkAcl.networkAclId} />,
          },
          { label: 'Associated with', value: formatSubnetCount(networkAcl.subnetIds.length) },
          { label: 'Default', value: formatYesNo(networkAcl.isDefault) },
          { label: 'VPC ID', value: <CopyableVpcLink vpcId={networkAcl.vpcId} /> },
          { label: 'Owner', value: formatValue(networkAcl.ownerId) },
        ]}
      />
    </Container>
  );
}

function RulesTab({
  networkAcl,
  direction,
}: {
  networkAcl: NetworkAclSummary;
  direction: NetworkAclRuleDirection;
}) {
  const navigate = useNavigate();
  const { segment, title } = EDIT_RULES_PAGES[direction];
  return (
    <NetworkAclRulesTable
      direction={direction}
      rules={direction === 'inbound' ? networkAcl.inboundRules : networkAcl.outboundRules}
      actions={
        <Button onClick={() => navigate(networkAclPaths.subpage(networkAcl.networkAclId, segment))}>
          {title}
        </Button>
      }
    />
  );
}

function SubnetsTab({ networkAcl }: { networkAcl: NetworkAclSummary }) {
  const navigate = useNavigate();
  const subnets = useVpcSubnets(networkAcl.vpcId ?? undefined);
  const associated = (subnets.data ?? []).filter((subnet) =>
    networkAcl.subnetIds.includes(subnet.subnetId),
  );
  if (subnets.error) {
    return (
      <ResourceErrorAlert
        error={subnets.error}
        resourceLabel="subnets"
        onRetry={() => void subnets.refetch()}
      />
    );
  }
  return (
    <Table
      items={associated}
      trackBy="subnetId"
      loading={subnets.isPending}
      loadingText="Loading subnets"
      columnDefinitions={[
        { id: 'name', header: 'Name', cell: (subnet) => formatValue(subnet.name) },
        {
          id: 'subnetId',
          header: 'Subnet ID',
          cell: (subnet) => <SubnetLink subnetId={subnet.subnetId} />,
          isRowHeader: true,
        },
        {
          id: 'availabilityZone',
          header: 'Availability Zone',
          cell: (subnet) =>
            formatAvailabilityZone(subnet.availabilityZone, subnet.availabilityZoneId),
        },
        { id: 'cidrBlock', header: 'IPv4 CIDR', cell: (subnet) => formatValue(subnet.cidrBlock) },
        {
          id: 'ipv6CidrBlock',
          header: 'IPv6 CIDR',
          cell: (subnet) => formatValue(subnet.ipv6CidrBlock),
        },
      ]}
      header={
        <Header
          variant="h2"
          counter={`(${networkAcl.subnetIds.length})`}
          actions={
            <Button
              onClick={() =>
                navigate(
                  networkAclPaths.subpage(networkAcl.networkAclId, EDIT_SUBNETS_PAGE.segment),
                )
              }
            >
              {EDIT_SUBNETS_PAGE.title}
            </Button>
          }
        >
          Subnet associations
        </Header>
      }
      empty={
        <EmptyState title="No subnet associations" description="No subnet uses this network ACL." />
      }
    />
  );
}

export function NetworkAclDetailPage() {
  const { networkAclId = '' } = useParams();
  const navigate = useNavigate();
  const networkAcl = useNetworkAcl(networkAclId);
  const actions = useNetworkAclActions(() => navigate(networkAclPaths.list));
  return (
    <ResourceDetailLayout
      id={networkAclId}
      resourceType="network ACL"
      query={networkAcl}
      listHref={networkAclPaths.list}
      listTitle="Network ACLs"
      actions={<ResourceActions resource={networkAcl.data} actions={actions} />}
    >
      {(acl) => (
        <SpaceBetween size="l">
          <EmulatorLimitAlert limit="network-acl-rules" />
          <DetailsContainer networkAcl={acl} />
          <DetailTabs
            ariaLabel="Network ACL details tabs"
            tabs={[
              {
                id: EDIT_RULES_PAGES.inbound.tab,
                label: 'Inbound rules',
                content: <RulesTab networkAcl={acl} direction="inbound" />,
              },
              {
                id: EDIT_RULES_PAGES.outbound.tab,
                label: 'Outbound rules',
                content: <RulesTab networkAcl={acl} direction="outbound" />,
              },
              {
                id: EDIT_SUBNETS_PAGE.tab,
                label: 'Subnet associations',
                content: <SubnetsTab networkAcl={acl} />,
              },
              {
                id: 'tags',
                label: 'Tags',
                content: (
                  <TagsTab
                    resourceId={acl.networkAclId}
                    tags={acl.tags}
                    invalidates={['network-acls']}
                  />
                ),
              },
            ]}
          />
        </SpaceBetween>
      )}
    </ResourceDetailLayout>
  );
}
