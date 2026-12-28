import Badge from '@cloudscape-design/components/badge';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../components/CopyableValue';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { formatUtcDate, formatUtcDateTime } from '../secretsmanager-format';
import { useSecretVersions } from '../secretsmanager-queries';
import type { SecretVersion } from '../secretsmanager-types';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<SecretVersion>[] = [
  {
    id: 'versionId',
    header: 'Version ID',
    cell: ({ versionId }) => (
      <CopyableValue label={`secret version ${versionId}`} value={versionId} />
    ),
    isRowHeader: true,
  },
  {
    id: 'stages',
    header: 'Staging labels',
    cell: ({ stages }) =>
      stages.length > 0 ? (
        <SpaceBetween direction="horizontal" size="xxs">
          {stages.map((stage) => (
            <Badge key={stage} color="blue">
              {stage}
            </Badge>
          ))}
        </SpaceBetween>
      ) : (
        EMPTY_VALUE
      ),
  },
  {
    id: 'lastAccessedDate',
    header: 'Last accessed',
    cell: (version) => formatUtcDate(version.lastAccessedDate),
  },
  {
    id: 'createdDate',
    header: 'Created on (UTC)',
    cell: (version) => formatUtcDateTime(version.createdDate),
    sortingField: 'createdDate',
  },
];

/** "Secret versions (n)", read-only, deprecated versions included. */
export function VersionsTab({ secretName }: { secretName: string }) {
  return (
    <ResourceTable
      variant="container"
      title="Secret versions"
      info={<InfoLink topic="Secret versions" />}
      query={useSecretVersions(secretName)}
      columnDefinitions={COLUMN_DEFINITIONS}
      defaultSorting={{ columnId: 'createdDate', isDescending: true }}
      getKey={(version) => version.versionId}
      getName={(version) => version.versionId}
      getSearchTexts={(version) => [version.versionId, ...version.stages]}
      emptyTitle="No versions"
      emptyDescription="This secret has no versions."
    />
  );
}
