import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatValue } from '../../ec2/ec2-format';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { editableNameColumn, useInlineNameEdit } from '../components/inline-name';
import { VpcLink } from '../components/network-links';
import { ResourceActions } from '../components/ResourceActions';
import { formatYesNo } from '../vpc-format';
import { useVpcFilteredQuery } from '../vpc-filter/use-vpc-filter';
import { networkAclPaths } from '../vpc-paths';
import { useNetworkAclActions } from './network-acl-actions';
import { formatSubnetCount } from './network-acl-format';
import type { NetworkAclSummary } from './network-acls-api';
import { useNetworkAcls } from './network-acls-queries';

const COLUMNS: TableProps.ColumnDefinition<NetworkAclSummary>[] = [
  editableNameColumn(),
  {
    id: 'networkAclId',
    header: 'Network ACL ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (acl) => (
      <RouterLink href={networkAclPaths.details(acl.networkAclId)}>{acl.networkAclId}</RouterLink>
    ),
    sortingField: 'networkAclId',
    isRowHeader: true,
  },
  {
    id: 'subnets',
    header: 'Associated with',
    cell: (acl) => formatSubnetCount(acl.subnetIds.length),
    sortingComparator: (left, right) => left.subnetIds.length - right.subnetIds.length,
  },
  {
    id: 'isDefault',
    header: 'Default',
    cell: (acl) => formatYesNo(acl.isDefault),
    sortingField: 'isDefault',
  },
  {
    id: 'vpcId',
    header: 'VPC ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: (acl) => <VpcLink vpcId={acl.vpcId} />,
    sortingField: 'vpcId',
  },
  {
    id: 'inboundRules',
    header: 'Inbound rules count',
    cell: (acl) => acl.inboundRules.length,
  },
  {
    id: 'outboundRules',
    header: 'Outbound rules count',
    cell: (acl) => acl.outboundRules.length,
  },
  {
    id: 'ownerId',
    header: 'Owner',
    minWidth: COLUMN_WIDTHS.accountId,
    cell: (acl) => formatValue(acl.ownerId),
  },
];

function searchTexts(acl: NetworkAclSummary): string[] {
  return [
    acl.networkAclId,
    acl.name,
    acl.vpcId,
    ...acl.subnetIds,
    ...acl.tags.map((tag) => `${tag.key}: ${tag.value}`),
  ].filter((text) => text !== null);
}

const vpcIdsOf = (acl: NetworkAclSummary) => [acl.vpcId];

export function NetworkAclListPage() {
  const navigate = useNavigate();
  const { query, notice } = useVpcFilteredQuery(useNetworkAcls(), vpcIdsOf);
  const inlineEdit = useInlineNameEdit<NetworkAclSummary>(
    'network-acls',
    (acl) => acl.networkAclId,
  );
  const actions = useNetworkAclActions();
  const openCreate = () => navigate(networkAclPaths.create());
  return (
    <ResourceTable
      title="Network ACLs"
      info={<InfoLink topic="Network ACLs" />}
      query={query}
      description={notice}
      columnDefinitions={COLUMNS}
      inlineEdit={inlineEdit}
      getKey={(acl) => acl.networkAclId}
      getName={(acl) => acl.networkAclId}
      getSearchTexts={searchTexts}
      emptyTitle="No network ACLs"
      emptyDescription="You don't have any network ACLs in this Region."
      emptyAction={<Button onClick={openCreate}>Create network ACL</Button>}
      isSelectable
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <ResourceActions resource={selected} actions={actions} />
          <Button variant="primary" onClick={openCreate}>
            Create network ACL
          </Button>
        </SpaceBetween>
      )}
    />
  );
}
