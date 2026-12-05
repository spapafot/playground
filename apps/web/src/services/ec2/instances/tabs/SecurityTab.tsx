import type { TableProps } from '@cloudscape-design/components/table';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { RouterLink } from '../../../../components/RouterLink';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../../ec2-format';
import { ec2Paths } from '../../ec2-paths';
import { formatPortRange, formatProtocol, formatRulePeer } from '../instance-format';
import { useInstanceSecurityGroupRules } from '../instances-queries';
import type { InstanceDetail, InstanceSecurityGroupRule } from '../instances-types';
import { copyable, DetailPairs, DetailSection, FilteredTable } from './tab-parts';

function ruleColumns(
  peerHeader: 'Source' | 'Destination',
  groupNames: ReadonlyMap<string, string>,
): ReadonlyArray<TableProps.ColumnDefinition<InstanceSecurityGroupRule>> {
  return [
    { id: 'name', header: 'Name', cell: (rule) => formatValue(rule.name) },
    {
      id: 'ruleId',
      header: 'Security group rule ID',
      cell: (rule) => rule.securityGroupRuleId,
      isRowHeader: true,
    },
    { id: 'portRange', header: 'Port range', cell: formatPortRange },
    { id: 'protocol', header: 'Protocol', cell: (rule) => formatProtocol(rule.ipProtocol) },
    { id: 'peer', header: peerHeader, cell: formatRulePeer },
    {
      id: 'securityGroups',
      header: 'Security groups',
      cell: (rule) =>
        rule.groupId ? (groupNames.get(rule.groupId) ?? rule.groupId) : MISSING_VALUE,
    },
    { id: 'description', header: 'Description', cell: (rule) => formatValue(rule.description) },
  ];
}

export function SecurityTab({ instance }: { instance: InstanceDetail }) {
  const rules = useInstanceSecurityGroupRules(instance.instanceId);
  const groupNames = new Map(
    instance.securityGroups.map((group) => [group.groupId, group.groupName]),
  );
  const inbound = (rules.data ?? []).filter((rule) => !rule.isEgress);
  const outbound = (rules.data ?? []).filter((rule) => rule.isEgress);
  const loadingText = rules.error ? rules.error.message : 'Loading rules';

  return (
    <SpaceBetween size="l">
      <DetailSection title="Security details">
        <DetailPairs
          items={[
            { label: 'IAM role', value: formatValue(instance.iamRoleName) },
            { label: 'Owner ID', value: copyable('Owner ID', instance.ownerId) },
            { label: 'Launch time', value: formatDetailDate(instance.launchTime) },
            {
              label: 'Security groups',
              value:
                instance.securityGroups.length > 0 ? (
                  <SpaceBetween size="xxs">
                    {instance.securityGroups.map((group) => (
                      <RouterLink key={group.groupId} href={ec2Paths.securityGroup(group.groupId)}>
                        {`${group.groupId} (${group.groupName})`}
                      </RouterLink>
                    ))}
                  </SpaceBetween>
                ) : (
                  MISSING_VALUE
                ),
            },
          ]}
        />
      </DetailSection>
      <DetailSection title="Inbound rules" counter={`(${inbound.length})`}>
        <FilteredTable
          ariaLabel="Inbound rules"
          items={inbound}
          columnDefinitions={ruleColumns('Source', groupNames)}
          filteringPlaceholder="Filter rules"
          emptyText="No inbound rules"
          loading={rules.isPending}
          loadingText={loadingText}
        />
      </DetailSection>
      <DetailSection title="Outbound rules" counter={`(${outbound.length})`}>
        <FilteredTable
          ariaLabel="Outbound rules"
          items={outbound}
          columnDefinitions={ruleColumns('Destination', groupNames)}
          filteringPlaceholder="Filter rules"
          emptyText="No outbound rules"
          loading={rules.isPending}
          loadingText={loadingText}
        />
      </DetailSection>
    </SpaceBetween>
  );
}
