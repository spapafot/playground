import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { ReactNode } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import {
  formatRuleAction,
  formatRuleNumber,
  formatRulePorts,
  formatRuleProtocol,
  formatRuleType,
  ruleCidr,
} from './network-acl-rules';
import type { NetworkAclRule, NetworkAclRuleDirection } from './network-acls-api';

const TITLES: Readonly<Record<NetworkAclRuleDirection, string>> = {
  inbound: 'Inbound rules',
  outbound: 'Outbound rules',
};

function columns(
  direction: NetworkAclRuleDirection,
): TableProps.ColumnDefinition<NetworkAclRule>[] {
  return [
    {
      id: 'ruleNumber',
      header: 'Rule number',
      cell: formatRuleNumber,
      isRowHeader: true,
    },
    { id: 'type', header: 'Type', cell: formatRuleType },
    { id: 'protocol', header: 'Protocol', cell: (rule) => formatRuleProtocol(rule.protocol) },
    { id: 'ports', header: 'Port range', cell: formatRulePorts },
    { id: 'cidr', header: direction === 'inbound' ? 'Source' : 'Destination', cell: ruleCidr },
    { id: 'action', header: 'Allow/Deny', cell: formatRuleAction },
  ];
}

interface NetworkAclRulesTableProps {
  direction: NetworkAclRuleDirection;
  /** In rule order, which is the order AWS evaluates them in. */
  rules: readonly NetworkAclRule[];
  actions?: ReactNode;
}

/** The rules of one direction of a network ACL, read-only. */
export function NetworkAclRulesTable({ direction, rules, actions }: NetworkAclRulesTableProps) {
  const title = TITLES[direction];
  return (
    <Table
      items={[...rules]}
      trackBy={(rule) => `${rule.ruleNumber}`}
      columnDefinitions={columns(direction)}
      ariaLabels={{ tableLabel: title }}
      wrapLines
      header={
        <Header variant="h2" counter={`(${rules.length})`} actions={actions}>
          {title}
        </Header>
      }
      empty={<EmptyState title="No rules" description="This network ACL has no rules." />}
    />
  );
}
