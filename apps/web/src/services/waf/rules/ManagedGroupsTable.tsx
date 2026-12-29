import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useManagedRuleGroups } from '../waf-queries';
import type { ManagedRuleGroup, Scope } from '../waf-types';
import { managedGroupNote, managedGroupTitle, sortManagedGroups } from './managed-group-texts';

function GroupDescription({ name, description }: ManagedRuleGroup) {
  const note = managedGroupNote(name);
  return (
    <SpaceBetween size="xxs">
      <div>{description ?? EMPTY_VALUE}</div>
      {note && <Box color="text-status-info">{note}</Box>}
    </SpaceBetween>
  );
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ManagedRuleGroup>[] = [
  {
    id: 'name',
    header: 'AWS-managed rule group',
    cell: ({ name }) => managedGroupTitle(name),
    isRowHeader: true,
    width: 300,
  },
  { id: 'capacity', header: 'Capacity', cell: ({ capacity }) => capacity, width: 100 },
  {
    id: 'description',
    header: 'Description',
    cell: (group) => <GroupDescription {...group} />,
  },
];

interface ManagedGroupsTableProps {
  scope: Scope;
  selected: readonly ManagedRuleGroup[];
  onSelect: (groups: ManagedRuleGroup[]) => void;
}

/** The managed groups with checkboxes, to start a web ACL with some of them. */
export function ManagedGroupsTable({ scope, selected, onSelect }: ManagedGroupsTableProps) {
  const { data: groups = [], error, isPending, refetch } = useManagedRuleGroups(scope);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="AWS-managed rule groups"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <Table
      variant="embedded"
      items={sortManagedGroups(groups)}
      columnDefinitions={COLUMN_DEFINITIONS}
      trackBy="name"
      wrapLines
      loading={isPending}
      loadingText="Loading AWS-managed rule groups"
      selectionType="multi"
      selectedItems={[...selected]}
      onSelectionChange={({ detail }) => onSelect(detail.selectedItems)}
      empty={<Box textAlign="center">No AWS-managed rule groups</Box>}
      ariaLabels={{
        selectionGroupLabel: 'AWS-managed rule group selection',
        allItemsSelectionLabel: () => 'Select all AWS-managed rule groups',
        itemSelectionLabel: (_selection, { name }) => `Select ${managedGroupTitle(name)}`,
        tableLabel: 'AWS-managed rule groups',
      }}
    />
  );
}
