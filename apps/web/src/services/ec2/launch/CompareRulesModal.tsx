import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import Table from '@cloudscape-design/components/table';
import { useQueries } from '@tanstack/react-query';

import { ApiError } from '../../../api/client';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { formatValue } from '../ec2-format';
import {
  formatPortRange,
  formatProtocol,
  formatRuleSource,
  ruleTypeOf,
} from '../security-groups/security-group-rules';
import type {
  SecurityGroupDetail,
  SecurityGroupRule,
} from '../security-groups/security-group-types';
import { securityGroupsApi } from '../security-groups/security-groups-api';
import { securityGroupQueryKeys } from '../security-groups/security-groups-queries';

interface ComparedRule {
  id: string;
  group: string;
  direction: string;
  rule: SecurityGroupRule;
}

function comparedRulesOf(group: SecurityGroupDetail): ComparedRule[] {
  const toRow = (direction: string) => (rule: SecurityGroupRule) => ({
    id: rule.ruleId,
    group: `${group.groupName} (${group.groupId})`,
    direction,
    rule,
  });
  return [
    ...group.inboundRules.map(toRow('Inbound')),
    ...group.outboundRules.map(toRow('Outbound')),
  ];
}

interface CompareRulesModalProps {
  groupIds: readonly string[];
  onDismiss: () => void;
}

/** "Compare security group rules": the rules of the chosen groups in one table. */
export function CompareRulesModal({ groupIds, onDismiss }: CompareRulesModalProps) {
  const groups = useQueries({
    queries: groupIds.map((groupId) => ({
      queryKey: securityGroupQueryKeys.detail(groupId),
      queryFn: () => securityGroupsApi.getSecurityGroup(groupId),
    })),
  });
  const failed = groups.find((group) => group.error instanceof ApiError);
  const rules = groups.flatMap((group) => (group.data ? comparedRulesOf(group.data) : []));

  return (
    <Modal
      visible
      size="max"
      header="Compare security group rules"
      closeAriaLabel="Close"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      {failed?.error instanceof ApiError ? (
        <ResourceErrorAlert
          error={failed.error}
          resourceLabel="security groups"
          onRetry={() => void failed.refetch()}
        />
      ) : (
        <Table
          variant="embedded"
          items={rules}
          trackBy="id"
          loading={groups.some((group) => group.isPending)}
          loadingText="Loading rules"
          empty={<Box textAlign="center">The chosen security groups have no rules.</Box>}
          columnDefinitions={[
            { id: 'group', header: 'Security group', cell: (row) => row.group, isRowHeader: true },
            { id: 'direction', header: 'Direction', cell: (row) => row.direction },
            { id: 'type', header: 'Type', cell: (row) => ruleTypeOf(row.rule).label },
            { id: 'protocol', header: 'Protocol', cell: (row) => formatProtocol(row.rule) },
            { id: 'portRange', header: 'Port range', cell: (row) => formatPortRange(row.rule) },
            {
              id: 'source',
              header: 'Source or destination',
              cell: (row) => formatRuleSource(row.rule),
            },
            {
              id: 'description',
              header: 'Description',
              cell: (row) => formatValue(row.rule.description),
            },
          ]}
        />
      )}
    </Modal>
  );
}
