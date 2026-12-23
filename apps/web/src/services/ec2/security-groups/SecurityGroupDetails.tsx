import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { TagsTable } from '../../../components/TagsTable';
import { CopyableVpcLink } from '../../vpc/components/network-links';
import { ManageTagsModal } from '../components/ManageTagsModal';
import { RelatedResourcesTab } from './RelatedResourcesTab';
import { RulesTable } from './RulesTable';
import { permissionEntriesLabel } from './security-group-rules';
import type { SecurityGroupDetail, SecurityGroupSummary } from './security-group-types';
import { VpcAssociationsTab } from './VpcAssociationsTab';

const DETAILS_COLUMNS = 4;

function copyable(label: string, value: string | null) {
  return value ? <CopyableValue label={label} value={value} /> : '-';
}

/** The "Details" key-value pairs of a security group; the console copies all but the counts. */
export function SecurityGroupDetailsContainer({ group }: { group: SecurityGroupSummary }) {
  const inbound = permissionEntriesLabel(group.inboundRuleCount);
  const outbound = permissionEntriesLabel(group.outboundRuleCount);
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={DETAILS_COLUMNS}
        items={[
          { label: 'Security group name', value: copyable('Security group name', group.groupName) },
          { label: 'Security group ID', value: copyable('Security group ID', group.groupId) },
          { label: 'Description', value: copyable('Description', group.description) },
          { label: 'VPC ID', value: <CopyableVpcLink vpcId={group.vpcId} /> },
          { label: 'Owner', value: copyable('Owner', group.ownerId) },
          { label: 'Inbound rules count', value: inbound },
          { label: 'Outbound rules count', value: outbound },
        ]}
      />
    </Container>
  );
}

interface SecurityGroupTabsProps {
  group: SecurityGroupDetail;
  onRefresh: () => void;
}

/** The tabs of a security group, on the detail page and in the list's split panel. */
export function SecurityGroupTabs({ group, onRefresh }: SecurityGroupTabsProps) {
  const [activeTabId, setActiveTabId] = useState('inbound');
  const [isManagingTags, setIsManagingTags] = useState(false);
  return (
    <>
      <Tabs
        activeTabId={activeTabId}
        onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
        tabs={[
          {
            id: 'inbound',
            label: 'Inbound rules',
            content: <RulesTable group={group} direction="inbound" onRefresh={onRefresh} />,
          },
          {
            id: 'outbound',
            label: 'Outbound rules',
            content: <RulesTable group={group} direction="outbound" onRefresh={onRefresh} />,
          },
          {
            id: 'vpc-associations',
            label: 'VPC associations',
            content: <VpcAssociationsTab group={group} />,
          },
          {
            id: 'related-resources',
            label: 'Related resources',
            content: <RelatedResourcesTab groupId={group.groupId} />,
          },
          {
            id: 'tags',
            label: 'Tags',
            content: (
              <TagsTable
                tags={Object.fromEntries(group.tags.map((tag) => [tag.key, tag.value]))}
                actions={<Button onClick={() => setIsManagingTags(true)}>Manage tags</Button>}
              />
            ),
          },
        ]}
      />
      {isManagingTags && (
        <ManageTagsModal
          resourceId={group.groupId}
          tags={group.tags}
          invalidates={['security-groups']}
          onDismiss={() => setIsManagingTags(false)}
        />
      )}
    </>
  );
}

export function SecurityGroupOverview(props: SecurityGroupTabsProps) {
  return (
    <SpaceBetween size="l">
      <SecurityGroupDetailsContainer group={props.group} />
      <SecurityGroupTabs {...props} />
    </SpaceBetween>
  );
}
