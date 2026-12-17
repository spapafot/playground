import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { InfoLink } from '../../../components/InfoLink';
import { STORAGE_CLASSES, type StorageClassOption } from './storage-classes';

export const STORAGE_CLASS_DESCRIPTION =
  'Amazon S3 offers a range of storage classes designed for different use cases.';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<StorageClassOption>[] = [
  { id: 'name', header: 'Storage class', cell: (option) => option.name, isRowHeader: true },
  {
    id: 'designedFor',
    header: 'Designed for',
    cell: (option) => option.designedFor,
    minWidth: 220,
  },
  { id: 'bucketType', header: 'Bucket type', cell: (option) => option.bucketType },
  { id: 'zones', header: 'Availability Zones', cell: (option) => option.availabilityZones },
  { id: 'duration', header: 'Min storage duration', cell: (option) => option.minStorageDuration },
  { id: 'size', header: 'Min billable object size', cell: (option) => option.minBillableSize },
  {
    id: 'monitoring',
    header: 'Monitoring and auto-tiering fees',
    cell: (option) => option.monitoringFees,
  },
  { id: 'retrieval', header: 'Retrieval fees', cell: (option) => option.retrievalFees },
];

interface StorageClassTableProps {
  value: string;
  onChange: (storageClass: string) => void;
  /** Off where the table sits inside another container. */
  isContainer?: boolean;
}

/** The console's table to choose a storage class from. */
export function StorageClassTable({ value, onChange, isContainer = true }: StorageClassTableProps) {
  return (
    <Table
      variant={isContainer ? 'container' : 'embedded'}
      items={STORAGE_CLASSES}
      columnDefinitions={COLUMN_DEFINITIONS}
      selectionType="single"
      trackBy="id"
      wrapLines
      selectedItems={STORAGE_CLASSES.filter((option) => option.id === value)}
      onSelectionChange={({ detail }) => {
        const [selected] = detail.selectedItems;
        if (selected) onChange(selected.id);
      }}
      ariaLabels={{
        tableLabel: 'Storage class',
        selectionGroupLabel: 'Storage class selection',
        itemSelectionLabel: (_selection, option) => option.name,
      }}
      header={
        <Header
          variant={isContainer ? 'h2' : 'h3'}
          info={<InfoLink topic="Storage class" />}
          description={STORAGE_CLASS_DESCRIPTION}
        >
          Storage class
        </Header>
      }
    />
  );
}
