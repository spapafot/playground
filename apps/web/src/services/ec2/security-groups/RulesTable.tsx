import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { RouterLink } from '../../../components/RouterLink';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  formatIpVersion,
  formatPortRange,
  formatProtocol,
  formatRuleSource,
  ruleTypeOf,
} from './security-group-rules';
import type { RuleDirection, SecurityGroupDetail, SecurityGroupRule } from './security-group-types';

const RULES_PAGE_SIZE = 10;

interface RulesTableProps {
  group: SecurityGroupDetail;
  direction: RuleDirection;
  onRefresh: () => void;
}

function sourceCell(rule: SecurityGroupRule) {
  const text = formatRuleSource(rule);
  return rule.referencedGroupId ? (
    <RouterLink href={ec2Paths.securityGroup(rule.referencedGroupId)}>{text}</RouterLink>
  ) : (
    text
  );
}

/** The Inbound rules or Outbound rules tab of a security group. */
export function RulesTable({ group, direction, onRefresh }: RulesTableProps) {
  const navigate = useNavigate();
  const isInbound = direction === 'inbound';
  const rules = isInbound ? group.inboundRules : group.outboundRules;
  const title = isInbound ? 'Inbound rules' : 'Outbound rules';
  const editLabel = isInbound ? 'Edit inbound rules' : 'Edit outbound rules';
  const editPath = isInbound
    ? ec2Paths.editInboundRules(group.groupId)
    : ec2Paths.editOutboundRules(group.groupId);
  const collection = useCollection(rules, {
    filtering: {
      filteringFunction: (rule, text) =>
        [
          rule.name,
          rule.ruleId,
          ruleTypeOf(rule).label,
          formatProtocol(rule),
          formatPortRange(rule),
          formatRuleSource(rule),
          rule.description,
        ].some((value) => value?.toLowerCase().includes(text.toLowerCase())),
      empty: (
        <EmptyState
          title={isInbound ? 'No inbound rules' : 'No outbound rules'}
          description={`This security group has no ${title.toLowerCase()}.`}
          action={<Button onClick={() => navigate(editPath)}>{editLabel}</Button>}
        />
      ),
      noMatch: <EmptyState title="No matches" description="We can't find a match." />,
    },
    pagination: { pageSize: RULES_PAGE_SIZE },
    sorting: {},
  });

  const columns: TableProps.ColumnDefinition<SecurityGroupRule>[] = [
    { id: 'name', header: 'Name', cell: (rule) => formatValue(rule.name) },
    {
      id: 'ruleId',
      header: 'Security group rule ID',
      cell: (rule) => rule.ruleId,
      sortingField: 'ruleId',
      isRowHeader: true,
    },
    { id: 'ipVersion', header: 'IP version', cell: formatIpVersion },
    { id: 'type', header: 'Type', cell: (rule) => ruleTypeOf(rule).label },
    { id: 'protocol', header: 'Protocol', cell: formatProtocol },
    { id: 'portRange', header: 'Port range', cell: formatPortRange },
    { id: 'source', header: isInbound ? 'Source' : 'Destination', cell: sourceCell },
    { id: 'description', header: 'Description', cell: (rule) => formatValue(rule.description) },
  ];

  return (
    <Table
      {...collection.collectionProps}
      items={collection.items}
      trackBy="ruleId"
      columnDefinitions={columns}
      header={
        <Header
          counter={`(${rules.length})`}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel={`Refresh ${title.toLowerCase()}`}
                onClick={onRefresh}
              />
              <Button onClick={() => navigate(editPath)}>{editLabel}</Button>
            </SpaceBetween>
          }
        >
          {title}
        </Header>
      }
      filter={
        <TextFilter
          {...collection.filterProps}
          filteringPlaceholder="Search"
          filteringAriaLabel="Search for resources"
        />
      }
      pagination={<Pagination {...collection.paginationProps} />}
    />
  );
}
