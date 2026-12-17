import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../config';
import { BucketConfigurationTable } from '../components/BucketConfigurationTable';
import { ObjectFilterSummary } from '../filters/ObjectFilterSummary';
import { s3Paths } from '../s3-paths';
import type { ArchiveConfiguration, Section } from '../s3-types';
import { propertiesApi } from './properties-api';
import { ARCHIVE_CONFIGURATIONS_DESCRIPTION } from './property-descriptions';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ArchiveConfiguration>[] = [
  { id: 'name', header: 'Name', cell: (item) => item.name, isRowHeader: true },
  {
    id: 'status',
    header: 'Status',
    cell: (item) => (
      <StatusIndicator type={item.enabled ? 'success' : 'stopped'}>
        {item.enabled ? 'Enabled' : 'Disabled'}
      </StatusIndicator>
    ),
  },
  { id: 'scope', header: 'Scope', cell: (item) => <ObjectFilterSummary filter={item.filter} /> },
  {
    id: 'archiveAccessDays',
    header: 'Days until transition to Archive Access tier',
    cell: (item) => item.archiveAccessDays ?? EMPTY_VALUE,
  },
  {
    id: 'deepArchiveAccessDays',
    header: 'Days until transition to Deep Archive Access tier',
    cell: (item) => item.deepArchiveAccessDays ?? EMPTY_VALUE,
  },
];

interface ArchiveConfigurationsSectionProps {
  bucketName: string;
  section: Section<ArchiveConfiguration[]>;
}

export function ArchiveConfigurationsSection({
  bucketName,
  section,
}: ArchiveConfigurationsSectionProps) {
  return (
    <BucketConfigurationTable
      bucketName={bucketName}
      title="Intelligent-Tiering Archive configurations"
      description={ARCHIVE_CONFIGURATIONS_DESCRIPTION}
      section={section}
      itemLabel="archive configuration"
      getName={(item) => item.name}
      columnDefinitions={COLUMN_DEFINITIONS}
      createLabel="Create configuration"
      createPath={s3Paths.createConfiguration(bucketName, 'archive')}
      editPath={(name) => s3Paths.editConfiguration(bucketName, 'archive', name)}
      deleteItems={(names) => propertiesApi.deleteArchiveConfigurations(bucketName, names)}
      empty={{ title: 'No archive configurations', description: 'No configurations to display.' }}
    />
  );
}
