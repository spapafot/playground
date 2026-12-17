import type { TableProps } from '@cloudscape-design/components/table';

import { BucketConfigurationTable } from '../../components/BucketConfigurationTable';
import { EnabledStatus } from '../../components/EnabledStatus';
import { ObjectFilterSummary } from '../../filters/ObjectFilterSummary';
import { buildS3Uri } from '../../s3-format';
import { s3Paths } from '../../s3-paths';
import type { Section } from '../../s3-types';
import { managementApi } from '../management-api';
import type { InventoryConfiguration } from '../management-types';

const DESCRIPTION =
  'You can create inventory configurations on a bucket to generate a flat file list of your ' +
  'objects and metadata. These scheduled reports can include all objects in the bucket or be ' +
  'limited to a shared prefix. The emulator keeps the configurations but delivers no reports.';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<InventoryConfiguration>[] = [
  { id: 'name', header: 'Name', cell: (item) => item.name, isRowHeader: true },
  { id: 'status', header: 'Status', cell: (item) => <EnabledStatus enabled={item.enabled} /> },
  {
    id: 'scope',
    header: 'Scope',
    cell: ({ prefix }) => <ObjectFilterSummary filter={{ prefix, tags: {} }} />,
  },
  {
    id: 'versions',
    header: 'Object versions',
    cell: (item) => (item.includesAllVersions ? 'All versions' : 'Current version'),
  },
  {
    id: 'destination',
    header: 'Destination',
    cell: (item) => buildS3Uri(item.destinationBucket, item.destinationPrefix),
  },
  { id: 'frequency', header: 'Frequency', cell: (item) => item.frequency },
  { id: 'format', header: 'Format', cell: (item) => item.format },
];

interface InventoryConfigurationsSectionProps {
  bucketName: string;
  section: Section<InventoryConfiguration[]>;
}

export function InventoryConfigurationsSection({
  bucketName,
  section,
}: InventoryConfigurationsSectionProps) {
  return (
    <BucketConfigurationTable
      bucketName={bucketName}
      title="Inventory configurations"
      description={DESCRIPTION}
      section={section}
      itemLabel="inventory configuration"
      getName={(item) => item.name}
      columnDefinitions={COLUMN_DEFINITIONS}
      createLabel="Create inventory configuration"
      createPath={s3Paths.createConfiguration(bucketName, 'inventory')}
      editPath={(name) => s3Paths.editConfiguration(bucketName, 'inventory', name)}
      deleteItems={(names) => managementApi.deleteInventoryConfigurations(bucketName, names)}
      empty={{
        title: 'No configurations',
        description: "You don't have any inventory configurations.",
      }}
    />
  );
}
