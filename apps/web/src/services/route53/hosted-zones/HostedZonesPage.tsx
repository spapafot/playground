import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { useSplitPanel } from '../../../shell/split-panel';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { createdByLabel, tierLabel, zoneTypeLabel } from '../route53-format';
import { route53Paths } from '../route53-paths';
import { useHostedZones } from '../route53-queries';
import type { HostedZone, HostedZoneTier } from '../route53-types';
import { ChangeTierModal } from './ChangeTierModal';
import { DeleteHostedZoneModal } from './DeleteHostedZoneModal';
import { HostedZonePanel } from './HostedZonePanel';

const TITLE = 'Hosted zones';
const FILTERING_PLACEHOLDER = 'Filter records by property or value';
const PANEL_SHARE = 0.25;

/** A zone with its columns as text, for the filter and the sorting. */
interface HostedZoneRow extends HostedZone {
  tierText: string;
  typeText: string;
  createdBy: string;
  descriptionText: string;
}

function toRow(zone: HostedZone): HostedZoneRow {
  return {
    ...zone,
    tierText: tierLabel(zone.tier),
    typeText: zoneTypeLabel(zone),
    createdBy: createdByLabel(zone),
    descriptionText: zone.description ?? '',
  };
}

const FILTERING_PROPERTIES = [
  { key: 'name', propertyLabel: 'Hosted zone name', groupValuesLabel: 'Hosted zone names' },
  { key: 'tierText', propertyLabel: 'Tier', groupValuesLabel: 'Tiers' },
  { key: 'typeText', propertyLabel: 'Type', groupValuesLabel: 'Types' },
  { key: 'createdBy', propertyLabel: 'Created by', groupValuesLabel: 'Created by values' },
  { key: 'descriptionText', propertyLabel: 'Description', groupValuesLabel: 'Descriptions' },
  { key: 'id', propertyLabel: 'Hosted zone ID', groupValuesLabel: 'Hosted zone IDs' },
];

const NAME_COLUMN: TableProps.ColumnDefinition<HostedZoneRow> = {
  id: 'name',
  header: 'Hosted zone name',
  cell: (zone) => <RouterLink href={route53Paths.hostedZone(zone.id)}>{zone.name}</RouterLink>,
  sortingField: 'name',
  isRowHeader: true,
};
const COLUMNS: TableProps.ColumnDefinition<HostedZoneRow>[] = [
  NAME_COLUMN,
  { id: 'tier', header: 'Tier', cell: (zone) => zone.tierText, sortingField: 'tierText' },
  { id: 'type', header: 'Type', cell: (zone) => zone.typeText, sortingField: 'typeText' },
  {
    id: 'createdBy',
    header: 'Created by',
    cell: (zone) => zone.createdBy,
    sortingField: 'createdBy',
  },
  {
    id: 'recordCount',
    header: 'Record count',
    cell: (zone) => zone.recordCount,
    sortingField: 'recordCount',
  },
  {
    id: 'description',
    header: 'Description',
    cell: (zone) => zone.descriptionText || EMPTY_VALUE,
    sortingField: 'descriptionText',
  },
  { id: 'id', header: 'Hosted zone ID', cell: (zone) => zone.id, sortingField: 'id' },
];

type OpenDialog =
  { kind: 'delete'; zone: HostedZone } | { kind: 'tier'; zone: HostedZone; tier: HostedZoneTier };

export function HostedZonesPage() {
  const navigate = useNavigate();
  const { data: zones, error, isPending, isFetching, refetch } = useHostedZones();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const rows = useMemo(() => zones?.map(toRow), [zones]);
  const { items, collectionProps, propertyFilterProps, paginationProps } = useEc2Collection(rows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: FILTERING_PLACEHOLDER,
    empty: (
      <EmptyState
        title="No hosted zones"
        description="There are no hosted zones created for this account."
        action={
          <Button onClick={() => navigate(route53Paths.createHostedZone)}>
            Create hosted zone
          </Button>
        }
      />
    ),
    trackBy: 'id',
    pageSize,
    defaultSorting: { sortingColumn: NAME_COLUMN },
  });
  const { selectedItems } = collectionProps;
  const selected = selectedItems.length === 1 ? selectedItems[0] : undefined;
  const total = zones?.length ?? 0;

  const splitPanel = useSplitPanel({
    header: selected ? 'Hosted zone details' : `${selectedItems.length} hosted zones selected`,
    content: selected ? (
      <HostedZonePanel key={selected.id} zone={selected} />
    ) : (
      <Box color="text-status-inactive">Select a hosted zone to see its details.</Box>
    ),
    position: 'side',
    size: PANEL_SHARE,
  });

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="hosted zones"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        onSelectionChange={(event) => {
          collectionProps.onSelectionChange?.(event);
          splitPanel.setOpen(true);
        }}
        items={items}
        columnDefinitions={COLUMNS}
        variant="full-page"
        stickyHeader
        selectionType="multi"
        loading={isPending}
        loadingText="Loading hosted zones"
        ariaLabels={{
          tableLabel: TITLE,
          selectionGroupLabel: 'Hosted zone selection',
          allItemsSelectionLabel: () => 'Select all hosted zones',
          itemSelectionLabel: (_selection, zone) => `Select ${zone.name} (${zone.id})`,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={selectedItems.length > 0 ? `(${selectedItems.length}/${total})` : `(${total})`}
            info={<InfoLink topic="Hosted zones" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh hosted zones"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!selected}
                  onClick={() => selected && navigate(route53Paths.hostedZone(selected.id))}
                >
                  View details
                </Button>
                <Button
                  disabled={!selected}
                  onClick={() => selected && navigate(route53Paths.editHostedZone(selected.id))}
                >
                  Edit
                </Button>
                <ButtonDropdown
                  disabled={!selected}
                  items={[
                    {
                      id: 'ADVANCED',
                      text: 'Upgrade to advanced',
                      disabled: selected?.tier === 'ADVANCED',
                    },
                    {
                      id: 'STANDARD',
                      text: 'Change to standard tier',
                      disabled: selected?.tier === 'STANDARD',
                    },
                  ]}
                  onItemClick={({ detail }) =>
                    selected &&
                    setDialog({ kind: 'tier', zone: selected, tier: detail.id as HostedZoneTier })
                  }
                >
                  Manage tier
                </ButtonDropdown>
                <Button
                  disabled={!selected}
                  onClick={() => selected && setDialog({ kind: 'delete', zone: selected })}
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(route53Paths.createHostedZone)}>
                  Create hosted zone
                </Button>
              </SpaceBetween>
            }
          >
            {TITLE}
          </Header>
        }
        filter={<PropertyFilter {...propertyFilterProps} />}
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="hosted zones"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {dialog?.kind === 'delete' && (
        <DeleteHostedZoneModal zone={dialog.zone} onDismiss={() => setDialog(null)} />
      )}
      {dialog?.kind === 'tier' && (
        <ChangeTierModal zone={dialog.zone} tier={dialog.tier} onDismiss={() => setDialog(null)} />
      )}
    </SpaceBetween>
  );
}
