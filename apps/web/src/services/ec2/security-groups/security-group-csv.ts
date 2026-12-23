import { formatValue } from '../ec2-format';
import { toCsvLine } from './csv-line';
import {
  formatIpVersion,
  formatPortRange,
  formatProtocol,
  formatRuleSource,
  permissionEntriesLabel,
  ruleTypeOf,
} from './security-group-rules';
import type { GroupRule, SecurityGroupSummary } from './security-group-types';

const GROUP_COLUMNS = [
  'Name',
  'Security group ID',
  'Security group name',
  'VPC ID',
  'Description',
  'Owner',
  'Inbound rules count',
  'Outbound rules count',
];

const RULE_COLUMNS = [
  'Security group ID',
  'Security group name',
  'Direction',
  'Name',
  'Security group rule ID',
  'IP version',
  'Type',
  'Protocol',
  'Port range',
  'Source or destination',
  'Description',
];

function toCsv(columns: readonly string[], rows: readonly string[][]): string {
  return [columns, ...rows].map(toCsvLine).join('\r\n');
}

/** The table's columns, one line per group. */
export function toGroupsCsv(groups: readonly SecurityGroupSummary[]): string {
  return toCsv(
    GROUP_COLUMNS,
    groups.map((group) => [
      formatValue(group.name),
      group.groupId,
      group.groupName,
      formatValue(group.vpcId),
      group.description,
      formatValue(group.ownerId),
      permissionEntriesLabel(group.inboundRuleCount),
      permissionEntriesLabel(group.outboundRuleCount),
    ]),
  );
}

/** One line per rule of the given groups, group by group, inbound rules first. */
export function toRulesCsv(
  groups: readonly SecurityGroupSummary[],
  rules: readonly GroupRule[],
): string {
  const rows = groups.flatMap((group) => {
    const groupRules = rules.filter((rule) => rule.groupId === group.groupId);
    const inbound = groupRules.filter((rule) => rule.direction === 'inbound');
    const outbound = groupRules.filter((rule) => rule.direction === 'outbound');
    return [...inbound, ...outbound].map((rule) => [
      group.groupId,
      group.groupName,
      rule.direction === 'inbound' ? 'Inbound' : 'Outbound',
      formatValue(rule.name),
      rule.ruleId,
      formatIpVersion(rule),
      ruleTypeOf(rule).label,
      formatProtocol(rule),
      formatPortRange(rule),
      formatRuleSource(rule),
      formatValue(rule.description),
    ]);
  });
  return toCsv(RULE_COLUMNS, rows);
}
