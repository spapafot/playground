import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import CollectionPreferences from '@cloudscape-design/components/collection-preferences';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { useSplitPanel } from '../../../shell/split-panel';
import { downloadTextFile } from '../../../utils/download-text-file';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatElapsedTime } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { toCsvFile } from '../shared/csv-file';
import { useInstanceTypes } from '../shared/instance-types-queries';
import { NO_BILLING_TEXT } from '../shared/no-billing';
import {
  DEFAULT_INSTANCE_TYPE_COLUMN_IDS,
  INSTANCE_TYPE_COLUMNS,
  INSTANCE_TYPE_FILTERING_PROPERTIES,
  instanceTypeColumns,
  toInstanceTypeRow,
  type InstanceTypeRow,
} from './instance-type-columns';
import { InstanceTypeDetails } from './InstanceTypeDetails';
import { InstanceTypeFinderModal } from './InstanceTypeFinderModal';

/** The captured page shows 50 rows. */
const DEFAULT_PAGE_SIZE = 50;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
const DEFAULT_COLUMN_IDS = new Set<string>(DEFAULT_INSTANCE_TYPE_COLUMN_IDS);
const DEFAULT_CONTENT_DISPLAY = INSTANCE_TYPE_COLUMNS.map((column) => ({
  id: column.id,
  visible: DEFAULT_COLUMN_IDS.has(column.id),
}));

const CSV_FILE_NAME = 'instance-types.csv';

/** Every column, shown or not, because the file is for further review. */
function downloadCsv(rows: readonly InstanceTypeRow[]): void {
  const csv = toCsvFile(
    INSTANCE_TYPE_COLUMNS.map((column) => column.header),
    rows.map((row) => INSTANCE_TYPE_COLUMNS.map((column) => String(column.cell(row)))),
  );
  downloadTextFile(CSV_FILE_NAME, csv, 'text/csv');
}

interface ListPreferences {
  pageSize: number;
  contentDisplay: ReadonlyArray<{ id: string; visible: boolean }>;
}

export function InstanceTypeListPage() {
  const instanceTypes = useInstanceTypes();
  const followLink = useFollowLink();
  const navigate = useNavigate();
  const [isFinding, setIsFinding] = useState(false);
  const [preferences, setPreferences] = useState<ListPreferences>({
    pageSize: DEFAULT_PAGE_SIZE,
    contentDisplay: DEFAULT_CONTENT_DISPLAY,
  });
  const rows = useMemo(
    () => instanceTypes.data?.instanceTypes.map(toInstanceTypeRow),
    [instanceTypes.data],
  );
  const collection = useEc2Collection<InstanceTypeRow>(rows, {
    filteringProperties: INSTANCE_TYPE_FILTERING_PROPERTIES,
    filteringPlaceholder: 'Filter instance types by attribute',
    empty: (
      <EmptyState
        title="No instance types"
        description="The emulator offers no instance types in this Region."
      />
    ),
    trackBy: 'instanceType',
    pageSize: preferences.pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'instanceType' } },
  });
  const selectedItems = collection.collectionProps.selectedItems ?? [];
  const selected = selectedItems.length === 1 ? selectedItems[0] : undefined;
  const splitPanel = useSplitPanel(
    selected
      ? {
          header: selected.instanceType,
          ariaLabel: 'Instance type details',
          content: <InstanceTypeDetails type={selected} />,
        }
      : {
          header:
            selectedItems.length > 1
              ? `${selectedItems.length} instance types selected`
              : 'Select an instance type',
          ariaLabel: 'Instance type details',
          content: (
            <Box color="text-status-inactive">
              Select an instance type above to see its details.
            </Box>
          ),
        },
  );
  const updatedAt = instanceTypes.dataUpdatedAt;
  // The type name is a link, as captured: it shows that type alone in the split panel
  const columns = instanceTypeColumns((row) => {
    collection.actions.setSelectedItems([row]);
    splitPanel.setOpen(true);
  });

  return (
    <SpaceBetween size="m">
      {instanceTypes.error && (
        <ResourceErrorAlert
          error={instanceTypes.error}
          resourceLabel="instance types"
          onRetry={() => void instanceTypes.refetch()}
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
        loading={instanceTypes.isPending && !instanceTypes.error}
        loadingText="Loading instance types"
        columnDefinitions={columns}
        columnDisplay={preferences.contentDisplay}
        ariaLabels={{
          tableLabel: 'Instance types',
          selectionGroupLabel: 'Instance types selection',
          allItemsSelectionLabel: () => 'Select all instance types',
          itemSelectionLabel: (_selection, item) => `Select ${item.instanceType}`,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={rows ? `(${rows.length})` : undefined}
            info={<InfoLink topic="Instance types" />}
            description={NO_BILLING_TEXT}
            actions={
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                {updatedAt > 0 && (
                  <Box fontSize="body-s" color="text-body-secondary">
                    <div>Last updated</div>
                    <div>{formatElapsedTime(updatedAt)} ago</div>
                  </Box>
                )}
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh instance types"
                  loading={instanceTypes.isFetching && !instanceTypes.isPending}
                  onClick={() => void instanceTypes.refetch()}
                />
                <Button onClick={() => setIsFinding(true)}>Instance type finder</Button>
                <ButtonDropdown
                  items={[
                    {
                      id: 'download-csv',
                      text: 'Download list CSV',
                      disabled: collection.allPageItems.length === 0,
                      disabledReason: 'No instance types match the filter.',
                    },
                    {
                      id: 'launch',
                      text: 'Launch instance',
                      href: ec2Paths.launchInstance({ instanceType: selected?.instanceType }),
                      disabled: !selected,
                      disabledReason: 'Select one instance type.',
                    },
                  ]}
                  onItemClick={({ detail }) => {
                    if (detail.id === 'download-csv') downloadCsv(collection.allPageItems);
                  }}
                  onItemFollow={followLink}
                >
                  Actions
                </ButtonDropdown>
              </SpaceBetween>
            }
          >
            Instance types
          </Header>
        }
        filter={<PropertyFilter {...collection.propertyFilterProps} />}
        pagination={<Pagination {...collection.paginationProps} />}
        preferences={
          <CollectionPreferences
            title="Preferences"
            confirmLabel="Confirm"
            cancelLabel="Cancel"
            preferences={preferences}
            pageSizePreference={{
              title: 'Page size',
              options: PAGE_SIZE_OPTIONS.map((value) => ({ value, label: `${value} types` })),
            }}
            contentDisplayPreference={{
              title: 'Column preferences',
              description: 'Customize the columns visibility and order.',
              options: INSTANCE_TYPE_COLUMNS.map((column) => ({
                id: column.id,
                label: column.header,
                alwaysVisible: column.id === 'instanceType',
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
      {isFinding && (
        <InstanceTypeFinderModal
          architecture={null}
          chooseLabel="Launch instance"
          onChoose={(instanceType) => void navigate(ec2Paths.launchInstance({ instanceType }))}
          onDismiss={() => setIsFinding(false)}
        />
      )}
    </SpaceBetween>
  );
}
