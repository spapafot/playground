import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { rdsPaths } from '../../rds-paths';
import { DeleteGroupsModal } from '../components/DeleteGroupsModal';
import {
  formatCounter,
  matchesCountText,
  NoMatch,
  PAGINATION_LABELS,
} from '../components/table-parts';
import { formatValue, PARAMETER_GROUP_TYPE_LABELS } from '../groups-format';
import { useDeleteParameterGroup, useParameterGroups } from '../groups-queries';
import type { ParameterGroup } from '../groups-types';
import { CopyParameterGroupModal } from './CopyParameterGroupModal';
import { ResetParametersModal } from './ResetParametersModal';

type TabId = 'custom' | 'default';
type ActionId = 'edit' | 'copy' | 'compare' | 'reset' | 'delete';
type OpenModal = Exclude<ActionId, 'edit' | 'compare'> | null;

const RESOURCE_LABEL = 'parameter groups';
const GROUPS_PER_COMPARISON = 2;
// Wide enough for 'default.aurora-postgresql16-limitless' and 'DB Cluster Parameter Group'; the
// table scrolls sideways as the console's does
const COLUMN_WIDTHS = { name: 320, family: 240, type: 240 };

/** A DB and a DB cluster parameter group may share a name. */
function groupKey(group: ParameterGroup): string {
  return `${group.kind}:${group.name}`;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ParameterGroup>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (group) => (
      <RouterLink href={rdsPaths.parameterGroup(group.kind, group.name)}>{group.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
    width: COLUMN_WIDTHS.name,
  },
  {
    id: 'family',
    header: 'Family',
    cell: (group) => group.family,
    sortingField: 'family',
    width: COLUMN_WIDTHS.family,
  },
  {
    id: 'type',
    header: 'Type',
    cell: (group) => PARAMETER_GROUP_TYPE_LABELS[group.kind],
    width: COLUMN_WIDTHS.type,
  },
  { id: 'description', header: 'Description', cell: (group) => formatValue(group.description) },
  {
    id: 'arn',
    header: 'ARN',
    cell: (group) => (group.arn ? <CopyableValue label="ARN" value={group.arn} /> : EMPTY_VALUE),
  },
];

function matchesGroup(group: ParameterGroup, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [group.name, group.family, group.description].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

/** The two selected groups, when RDS can compare them: it needs two groups of one type. */
function comparisonOf(
  selected: readonly ParameterGroup[],
): { first: ParameterGroup; second: ParameterGroup } | null {
  const [first, second] = selected;
  if (selected.length !== GROUPS_PER_COMPARISON || !first || !second) return null;
  return first.kind === second.kind ? { first, second } : null;
}

interface GroupsTableProps {
  tab: TabId;
  groups: ParameterGroup[];
  /** The selected groups of both tabs, because Compare also takes one of each. */
  selectedOnAllTabs: ParameterGroup[];
  onSelect: (selected: ParameterGroup[]) => void;
  isPending: boolean;
  isFetching: boolean;
  onRefresh: () => void;
}

function GroupsTable({
  tab,
  groups,
  selectedOnAllTabs,
  onSelect,
  isPending,
  isFetching,
  onRefresh,
}: GroupsTableProps) {
  const navigate = useNavigate();
  const deleteParameterGroup = useDeleteParameterGroup();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const isCustom = tab === 'custom';
  const title = isCustom ? 'Custom parameter groups' : 'Default parameter groups';
  const filterText = isCustom
    ? 'Filter by custom parameter groups'
    : 'Filter by default parameter groups';

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(groups, {
      filtering: {
        filteringFunction: matchesGroup,
        empty: (
          <EmptyState
            title="No parameter group found"
            description=""
            action={
              isCustom ? (
                <Button onClick={() => navigate(rdsPaths.createParameterGroup)}>
                  Create parameter group
                </Button>
              ) : undefined
            }
          />
        ),
        noMatch: (
          <NoMatch resourceLabel={RESOURCE_LABEL} onClear={() => actions.setFiltering('')} />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
    });
  const selected = selectedOnAllTabs.filter((group) => group.isDefault === !isCustom);
  const [single] = selected.length === 1 ? selected : [];
  const comparison = comparisonOf(selectedOnAllTabs);
  const compareItem = {
    id: 'compare',
    text: 'Compare',
    disabled: comparison === null,
    disabledReason:
      'Select exactly two parameter groups of the same type. A group that you selected on the other tab counts too.',
  };

  function runAction(actionId: ActionId): void {
    if (actionId === 'edit') {
      if (single) navigate(rdsPaths.editParameterGroup(single.kind, single.name));
      return;
    }
    if (actionId === 'compare') {
      if (comparison) {
        const { first, second } = comparison;
        navigate(rdsPaths.compareParameterGroups(first.kind, first.name, second.name));
      }
      return;
    }
    setOpenModal(actionId);
  }

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        selectedItems={selected}
        onSelectionChange={({ detail }) => onSelect(detail.selectedItems)}
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="container"
        resizableColumns
        selectionType="multi"
        trackBy={groupKey}
        loading={isPending}
        loadingText="Loading parameter groups"
        ariaLabels={{
          selectionGroupLabel: `${title} selection`,
          allItemsSelectionLabel: () => `Select all ${title.toLowerCase()}`,
          itemSelectionLabel: (_selection, group) => `Select ${group.name}`,
          tableLabel: title,
        }}
        header={
          <Header
            counter={formatCounter(groups.length, selected.length)}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh"
                  loading={isFetching && !isPending}
                  onClick={onRefresh}
                />
                <ButtonDropdown
                  disabled={selected.length === 0}
                  items={
                    isCustom
                      ? [
                          { id: 'edit', text: 'Edit', disabled: !single },
                          { id: 'copy', text: 'Copy', disabled: !single },
                          compareItem,
                          { id: 'reset', text: 'Reset', disabled: !single },
                          { id: 'delete', text: 'Delete', disabled: selected.length === 0 },
                        ]
                      : [compareItem]
                  }
                  onItemClick={({ detail }) => runAction(detail.id as ActionId)}
                >
                  Actions
                </ButtonDropdown>
                {isCustom && (
                  <Button variant="primary" onClick={() => navigate(rdsPaths.createParameterGroup)}>
                    Create parameter group
                  </Button>
                )}
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={filterText}
            filteringAriaLabel={filterText}
            countText={matchesCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {openModal === 'copy' && single && (
        <CopyParameterGroupModal
          kind={single.kind}
          sourceName={single.name}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'reset' && single && (
        <ResetParametersModal
          kind={single.kind}
          groupName={single.name}
          parameterNames={[]}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'delete' && (
        <DeleteGroupsModal
          resourceLabel="parameter group"
          groups={selected}
          nameOf={(group) => group.name}
          deleteGroup={(group) =>
            deleteParameterGroup.mutateAsync({ kind: group.kind, name: group.name })
          }
          onDismiss={() => setOpenModal(null)}
          onDeleted={(deleted) =>
            onSelect(
              selected.filter(
                (group) => !deleted.some((gone) => groupKey(gone) === groupKey(group)),
              ),
            )
          }
        />
      )}
    </>
  );
}

/**
 * One list for DB parameter groups and DB cluster parameter groups, split into the captured
 * Custom and Default tabs. The tab is kept in ?tab= so it can be linked.
 */
export function ParameterGroupsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: TabId = searchParams.get('tab') === 'default' ? 'default' : 'custom';
  const instanceGroups = useParameterGroups('instance');
  const clusterGroups = useParameterGroups('cluster');
  const error = instanceGroups.error ?? clusterGroups.error;
  const [selectedKeys, setSelectedKeys] = useState<readonly string[]>([]);
  const allGroups = [...(instanceGroups.data ?? []), ...(clusterGroups.data ?? [])];
  const selectedGroups = allGroups.filter((group) => selectedKeys.includes(groupKey(group)));
  const isPending = instanceGroups.isPending || clusterGroups.isPending;
  const isFetching = instanceGroups.isFetching || clusterGroups.isFetching;

  function refresh(): void {
    void instanceGroups.refetch();
    void clusterGroups.refetch();
  }

  function table(tabId: TabId) {
    return (
      <GroupsTable
        tab={tabId}
        groups={allGroups.filter((group) => group.isDefault === (tabId === 'default'))}
        selectedOnAllTabs={selectedGroups}
        onSelect={(selected) =>
          setSelectedKeys(
            [
              ...selectedGroups.filter((group) => group.isDefault !== (tabId === 'default')),
              ...selected,
            ].map(groupKey),
          )
        }
        isPending={isPending}
        isFetching={isFetching}
        onRefresh={refresh}
      />
    );
  }

  return (
    <SpaceBetween size="m">
      <Header variant="h1" info={<InfoLink topic="Parameter groups" />}>
        Parameter groups
      </Header>
      {error && (
        <ResourceErrorAlert error={error} resourceLabel={RESOURCE_LABEL} onRetry={refresh} />
      )}
      <Tabs
        ariaLabel="Parameter groups table tabs"
        activeTabId={tab}
        onChange={({ detail }) =>
          setSearchParams(detail.activeTabId === 'default' ? { tab: 'default' } : {})
        }
        tabs={[
          { id: 'custom', label: 'Custom', content: table('custom') },
          { id: 'default', label: 'Default', content: table('default') },
        ]}
      />
    </SpaceBetween>
  );
}
