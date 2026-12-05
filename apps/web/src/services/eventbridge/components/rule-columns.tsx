import type { TableProps } from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatRuleType } from '../eventbridge-format';
import { eventbridgePaths } from '../eventbridge-paths';
import type { RuleSummary } from '../eventbridge-types';
import { RuleStatus } from './RuleStatus';

/**
 * Columns of the captured rules table: Name | Status | Type | Event bus | ARN | Description.
 * The bus detail's Rules tab leaves out Event bus.
 */
export function buildRuleColumns({
  includeEventBus,
}: {
  includeEventBus: boolean;
}): TableProps.ColumnDefinition<RuleSummary>[] {
  const columns: TableProps.ColumnDefinition<RuleSummary>[] = [
    {
      id: 'name',
      header: 'Name',
      cell: (rule) => (
        <RouterLink href={eventbridgePaths.rule(rule.eventBusName, rule.name)}>
          {rule.name}
        </RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (rule) => <RuleStatus state={rule.state} />,
      sortingField: 'state',
    },
    {
      id: 'type',
      header: 'Type',
      cell: (rule) => formatRuleType(rule.type),
      sortingField: 'type',
    },
    {
      id: 'eventBus',
      header: 'Event bus',
      cell: (rule) => rule.eventBusName,
      sortingField: 'eventBusName',
    },
    {
      id: 'arn',
      header: 'ARN',
      cell: (rule) => <CopyableValue label="ARN" value={rule.arn} />,
      sortingField: 'arn',
    },
    {
      id: 'description',
      header: 'Description',
      cell: (rule) => rule.description ?? EMPTY_VALUE,
      sortingField: 'description',
    },
  ];
  return includeEventBus ? columns : columns.filter((column) => column.id !== 'eventBus');
}
