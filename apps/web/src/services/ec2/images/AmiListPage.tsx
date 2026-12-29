import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useSplitPanel } from '../../../shell/split-panel';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatListDate, formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import {
  ListPreferences,
  SCOPE_FILTER_GRID,
  useListPreferences,
  type ColumnOption,
} from '../volumes/list-preferences';
import { isDisabledImage, LAUNCH_DISABLED_REASON } from './ami-rules';
import { AmiActions } from './AmiActions';
import { AmiDetails, blockDevicesText, visibilityLabel } from './AmiDetails';
import { isImagePending, useImages } from './images-queries';
import type { ImageScope, ImageSummary } from './images-types';

const SCOPE_OPTIONS: Array<{ value: ImageScope; label: string }> = [
  { value: 'self', label: 'Owned by me' },
  { value: 'private', label: 'Private images' },
  { value: 'public', label: 'Public images' },
  { value: 'disabled', label: 'Disabled images' },
];

const EMPTY_TEXTS: Readonly<Record<ImageScope, string>> = {
  self: "You don't own any AMIs in this Region.",
  private: 'There are no private AMIs in this Region.',
  public: 'There are no public AMIs in this Region.',
  disabled: "You don't have any disabled AMIs in this Region.",
};

// The page belongs to the storage areas, which own its routes
const RECYCLE_BIN_PATH = '/ec2/recycle-bin?type=EC2_IMAGE';

type Column = TableProps.ColumnDefinition<ImageSummary> & { id: string; header: string };

const COLUMNS: Column[] = [
  { id: 'name', header: 'Name', cell: (image) => formatValue(image.nameTag) },
  {
    id: 'imageId',
    header: 'AMI ID',
    cell: (image) => <RouterLink href={ec2Paths.ami(image.imageId)}>{image.imageId}</RouterLink>,
    sortingField: 'imageId',
    isRowHeader: true,
  },
  {
    id: 'amiName',
    header: 'AMI name',
    cell: (image) => formatValue(image.name),
    sortingField: 'name',
  },
  { id: 'source', header: 'Source', cell: (image) => formatValue(image.imageLocation) },
  { id: 'owner', header: 'Owner', cell: (image) => formatValue(image.ownerId) },
  { id: 'visibility', header: 'Visibility', cell: visibilityLabel },
  {
    id: 'status',
    header: 'Status',
    cell: (image) => <Ec2StateIndicator state={image.state} />,
    sortingField: 'state',
  },
  {
    id: 'creationDate',
    header: 'Creation date',
    cell: (image) => formatListDate(image.creationDate),
    sortingField: 'creationDate',
  },
  {
    id: 'platform',
    header: 'Platform',
    cell: (image) => formatValue(image.platformDetails),
    sortingField: 'platformDetails',
  },
  {
    id: 'rootDeviceName',
    header: 'Root device name',
    cell: (image) => formatValue(image.rootDeviceName),
  },
  {
    id: 'rootDeviceType',
    header: 'Root device type',
    cell: (image) => formatValue(image.rootDeviceType),
  },
  { id: 'blockDevices', header: 'Block devices', cell: blockDevicesText },
  {
    id: 'virtualization',
    header: 'Virtualization',
    cell: (image) => formatValue(image.virtualizationType),
  },
  {
    id: 'architecture',
    header: 'Architecture',
    cell: (image) => formatValue(image.architecture),
    sortingField: 'architecture',
  },
  { id: 'bootMode', header: 'Boot mode', cell: (image) => formatValue(image.bootMode) },
  {
    id: 'deregistrationProtection',
    header: 'Deregistration protection',
    cell: (image) => formatValue(image.deregistrationProtection),
  },
  {
    id: 'usageOperation',
    header: 'Usage operation',
    cell: (image) => formatValue(image.usageOperation),
  },
  { id: 'description', header: 'Description', cell: (image) => formatValue(image.description) },
  {
    id: 'deprecationTime',
    header: 'Deprecation time',
    cell: (image) => formatListDate(image.deprecationTime),
    sortingField: 'deprecationTime',
  },
];

const COLUMN_OPTIONS: ColumnOption[] = COLUMNS.map((column) => ({
  id: column.id,
  label: column.header,
  alwaysVisible: column.id === 'imageId',
}));

const HIDDEN_BY_DEFAULT = [
  'virtualization',
  'architecture',
  'bootMode',
  'deregistrationProtection',
  'usageOperation',
  'description',
  'deprecationTime',
];

const FILTERING_PROPERTIES = [
  { key: 'imageId', propertyLabel: 'AMI ID', groupValuesLabel: 'AMI ID values' },
  { key: 'name', propertyLabel: 'AMI name', groupValuesLabel: 'AMI name values' },
  { key: 'architecture', propertyLabel: 'Architecture', groupValuesLabel: 'Architecture values' },
  { key: 'platformDetails', propertyLabel: 'Platform', groupValuesLabel: 'Platform values' },
  {
    key: 'rootDeviceType',
    propertyLabel: 'Root device type',
    groupValuesLabel: 'Root device type values',
  },
  { key: 'description', propertyLabel: 'Description', groupValuesLabel: 'Description values' },
];

export function AmiListPage() {
  const navigate = useNavigate();
  const [scope, setScope] = useState<ImageScope>('self');
  const images = useImages(scope);
  const [preferences, setPreferences] = useListPreferences(COLUMN_OPTIONS, HIDDEN_BY_DEFAULT);
  const collection = useEc2Collection(images.data, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Search',
    empty: <EmptyState title="No AMIs found" description={EMPTY_TEXTS[scope]} />,
    trackBy: 'imageId',
    pageSize: preferences.pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'creationDate' }, isDescending: true },
  });
  const [selected] = collection.collectionProps.selectedItems ?? [];
  const splitPanel = useSplitPanel(
    selected
      ? {
          header: selected.imageId,
          content: <AmiDetails image={selected} />,
        }
      : { header: 'Select an AMI', content: <Box>Select an AMI above.</Box> },
  );
  const scopeOption = SCOPE_OPTIONS.find((option) => option.value === scope) ?? null;

  if (images.error && !images.data) {
    return (
      <ResourceErrorAlert
        error={images.error}
        resourceLabel="AMIs"
        onRetry={() => void images.refetch()}
      />
    );
  }

  return (
    <Table
      {...collection.collectionProps}
      onSelectionChange={(event) => {
        collection.collectionProps.onSelectionChange?.(event);
        splitPanel.setOpen(true);
      }}
      items={collection.items}
      selectionType="single"
      variant="full-page"
      loading={images.isPending}
      loadingText="Loading AMIs"
      columnDefinitions={COLUMNS}
      columnDisplay={preferences.contentDisplay}
      wrapLines={preferences.wrapLines}
      ariaLabels={{
        selectionGroupLabel: 'AMI selection',
        itemSelectionLabel: (_selection, image) => image.imageId,
      }}
      header={
        <Header
          variant="awsui-h1-sticky"
          counter={images.data ? `(${images.data.length})` : undefined}
          info={<InfoLink topic="Amazon Machine Images (AMIs)" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh AMIs"
                onClick={() => void images.refetch()}
              />
              <Button onClick={() => navigate(RECYCLE_BIN_PATH)}>Recycle Bin</Button>
              <AmiActions
                image={selected}
                onDeregistered={() => collection.actions.setSelectedItems([])}
              />
              <Button
                variant="primary"
                disabled={!selected || isImagePending(selected) || isDisabledImage(selected)}
                disabledReason={
                  selected && isDisabledImage(selected) ? LAUNCH_DISABLED_REASON : undefined
                }
                onClick={() =>
                  selected && navigate(ec2Paths.launchInstance({ imageId: selected.imageId }))
                }
              >
                Launch instance from AMI
              </Button>
            </SpaceBetween>
          }
        >
          Amazon Machine Images (AMIs)
        </Header>
      }
      filter={
        <Grid gridDefinition={SCOPE_FILTER_GRID}>
          <Select
            inlineLabelText="AMI scope"
            options={SCOPE_OPTIONS}
            selectedOption={scopeOption}
            onChange={({ detail }) => {
              setScope(detail.selectedOption.value as ImageScope);
              collection.actions.setSelectedItems([]);
            }}
          />
          <PropertyFilter {...collection.propertyFilterProps} />
        </Grid>
      }
      pagination={<Pagination {...collection.paginationProps} />}
      preferences={
        <ListPreferences
          preferences={preferences}
          columns={COLUMN_OPTIONS}
          resourceLabel="AMIs"
          onChange={setPreferences}
        />
      }
    />
  );
}
