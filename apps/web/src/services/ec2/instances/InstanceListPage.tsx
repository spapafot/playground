import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import CollectionPreferences from '@cloudscape-design/components/collection-preferences';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { useReportError } from '../../../shell/notifications';
import { useEc2Collection } from '../components/use-ec2-collection';
import { useSavedFilterSets } from '../components/use-saved-filter-sets';
import { formatElapsedTime } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { LAUNCH_FROM_TEMPLATE_PATH, useInstanceActions } from './actions/use-instance-actions';
import {
  INSTANCE_COLUMNS,
  instanceFilteringProperties,
  toInstanceRow,
  type InstanceRow,
} from './instance-columns';
import { useInstanceSplitPanel } from './InstanceSplitPanel';
import { useInstances, useRenameInstance } from './instances-queries';
import { filterQueryFromSearchParams } from './url-filter-query';
import { useNow } from './use-now';

const PAGE_SIZE_OPTIONS = [10, 25, 50];
const FILTER_SETS_STORAGE_KEY = 'playground.ec2.instances.filterSets';
// All 17 columns are visible in the captured list
const DEFAULT_CONTENT_DISPLAY = INSTANCE_COLUMNS.map((column) => ({
  id: column.id ?? '',
  visible: true,
}));

interface ListPreferences {
  pageSize: number;
  contentDisplay: ReadonlyArray<{ id: string; visible: boolean }>;
}

function LastUpdated({ updatedAt }: { updatedAt: number }) {
  const now = useNow();
  if (!updatedAt) return null;
  return (
    <Box fontSize="body-s" color="text-body-secondary">
      <div>Last updated</div>
      <div>{formatElapsedTime(updatedAt, Math.max(now, updatedAt))} ago</div>
    </Box>
  );
}

export function InstanceListPage() {
  const instances = useInstances();
  const navigate = useNavigate();
  const followLink = useFollowLink();
  const rename = useRenameInstance();
  const reportError = useReportError();
  const [preferences, setPreferences] = useState<ListPreferences>({
    pageSize: DEFAULT_PAGE_SIZE,
    contentDisplay: DEFAULT_CONTENT_DISPLAY,
  });
  const rows = useMemo(() => instances.data?.map(toInstanceRow), [instances.data]);
  const filteringProperties = useMemo(
    () => instanceFilteringProperties(instances.data ?? []),
    [instances.data],
  );
  const [searchParams] = useSearchParams();
  const search = searchParams.toString();
  // A link such as the Dashboard's "Instances (running)" presets the filter with ?state=running
  const urlQuery = useMemo(
    () => filterQueryFromSearchParams(new URLSearchParams(search), instanceFilteringProperties([])),
    [search],
  );
  const collection = useEc2Collection<InstanceRow>(rows, {
    filteringProperties,
    defaultQuery: urlQuery,
    filteringPlaceholder: 'Filter Instance by attribute or tag (case-sensitive)',
    empty: (
      <EmptyState
        title="No instances"
        description="You do not have any instances in this region"
        action={
          <Button onClick={() => navigate(ec2Paths.launchInstance())}>Launch instances</Button>
        }
      />
    ),
    trackBy: 'instanceId',
    pageSize: preferences.pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'launchTime' }, isDescending: true },
  });
  // defaultQuery only applies on mount; a later link to this page (the side navigation's
  // "Instances") changes only the URL, so follow it
  const appliedSearch = useRef(search);
  const { setPropertyFiltering } = collection.actions;
  useEffect(() => {
    if (appliedSearch.current === search) return;
    appliedSearch.current = search;
    setPropertyFiltering(urlQuery);
  }, [search, urlQuery, setPropertyFiltering]);
  const savedFilterSets = useSavedFilterSets({
    storageKey: FILTER_SETS_STORAGE_KEY,
    query: collection.propertyFilterProps.query,
    onQueryChange: setPropertyFiltering,
  });
  const selectedItems = collection.collectionProps.selectedItems ?? [];
  const actions = useInstanceActions(selectedItems);
  const splitPanel = useInstanceSplitPanel(selectedItems);
  const total = instances.data?.length;
  const counter =
    total === undefined
      ? undefined
      : selectedItems.length > 0
        ? `(${selectedItems.length}/${total})`
        : `(${total})`;

  const submitName: TableProps.SubmitEditFunction<InstanceRow> = async (item, _column, value) => {
    try {
      await rename.mutateAsync({ instance: item, name: typeof value === 'string' ? value : '' });
    } catch (error) {
      reportError(error as Parameters<typeof reportError>[0], 'Failed to save the Name tag');
      throw error;
    }
  };

  return (
    <>
      <SpaceBetween size="m">
        {instances.error && (
          <ResourceErrorAlert
            error={instances.error}
            resourceLabel="instances"
            onRetry={() => void instances.refetch()}
          />
        )}
        <Table
          {...collection.collectionProps}
          onSelectionChange={(event) => {
            collection.collectionProps.onSelectionChange?.(event);
            splitPanel.setOpen(true);
          }}
          items={collection.items}
          selectionType="multi"
          variant="full-page"
          stickyHeader
          resizableColumns
          loading={instances.isPending && !instances.error}
          loadingText="Loading instances"
          columnDefinitions={INSTANCE_COLUMNS}
          columnDisplay={preferences.contentDisplay}
          submitEdit={submitName}
          ariaLabels={{
            tableLabel: 'Instances',
            selectionGroupLabel: 'Instances selection',
            allItemsSelectionLabel: () => 'Select all instances',
            itemSelectionLabel: (_selection, item) => `Select ${item.instanceId}`,
            activateEditLabel: (column, item) => `Edit ${item.instanceId} ${String(column.header)}`,
            cancelEditLabel: () => 'Cancel editing',
            submitEditLabel: () => 'Save',
          }}
          header={
            <Header
              variant="awsui-h1-sticky"
              counter={counter}
              info={<InfoLink topic="Instances" />}
              actions={
                <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                  <LastUpdated updatedAt={instances.dataUpdatedAt} />
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh instances"
                    onClick={() => void instances.refetch()}
                  />
                  {actions.stateMenu}
                  {actions.actionsMenu}
                  <ButtonDropdown
                    variant="primary"
                    ariaLabel="More actions"
                    mainAction={{
                      text: 'Launch instances',
                      href: ec2Paths.launchInstance(),
                      onFollow: followLink,
                    }}
                    items={[
                      {
                        id: 'launch-from-template',
                        text: 'Launch instance from template',
                        href: LAUNCH_FROM_TEMPLATE_PATH,
                      },
                    ]}
                    onItemFollow={followLink}
                  />
                </SpaceBetween>
              }
            >
              Instances
            </Header>
          }
          filter={<PropertyFilter {...collection.propertyFilterProps} {...savedFilterSets.slots} />}
          pagination={<Pagination {...collection.paginationProps} />}
          preferences={
            <CollectionPreferences
              title="Preferences"
              confirmLabel="Confirm"
              cancelLabel="Cancel"
              preferences={preferences}
              pageSizePreference={{
                title: 'Page size',
                options: PAGE_SIZE_OPTIONS.map((value) => ({ value, label: `${value} instances` })),
              }}
              contentDisplayPreference={{
                title: 'Column preferences',
                description: 'Customize the columns visibility and order.',
                options: INSTANCE_COLUMNS.map((column) => ({
                  id: column.id ?? '',
                  label: String(column.header),
                  alwaysVisible: column.id === 'instanceId',
                })),
              }}
              onConfirm={({ detail }) =>
                setPreferences({
                  pageSize: detail.pageSize ?? DEFAULT_PAGE_SIZE,
                  contentDisplay: detail.contentDisplay ?? DEFAULT_CONTENT_DISPLAY,
                })
              }
            />
          }
        />
      </SpaceBetween>
      {actions.modal}
      {savedFilterSets.dialog}
    </>
  );
}
