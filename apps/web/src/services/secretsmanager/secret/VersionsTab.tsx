import Badge from '@cloudscape-design/components/badge';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatUtcDate, formatUtcDateTime } from '../secretsmanager-format';
import { useSecretVersions } from '../secretsmanager-queries';
import type { SecretVersion } from '../secretsmanager-types';

function byNewestFirst(left: SecretVersion, right: SecretVersion): number {
  return (right.createdDate ?? '').localeCompare(left.createdDate ?? '');
}

/** "Secret versions (n)", read-only, deprecated versions included. */
export function VersionsTab({ secretName }: { secretName: string }) {
  const versions = useSecretVersions(secretName);

  if (versions.error) {
    return (
      <ResourceErrorAlert
        error={versions.error}
        resourceLabel="secret versions"
        onRetry={() => void versions.refetch()}
      />
    );
  }

  const items = [...(versions.data ?? [])].sort(byNewestFirst);

  return (
    <Table
      items={items}
      trackBy="versionId"
      loading={versions.isPending}
      loadingText="Loading secret versions"
      header={
        <Header
          counter={versions.data ? `(${items.length})` : undefined}
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh secret versions"
              loading={versions.isFetching}
              onClick={() => void versions.refetch()}
            />
          }
        >
          Secret versions
        </Header>
      }
      columnDefinitions={[
        {
          id: 'versionId',
          header: 'Version ID',
          cell: (version) => version.versionId,
          isRowHeader: true,
        },
        {
          id: 'stages',
          header: 'Staging labels',
          cell: (version) =>
            version.stages.length > 0 ? (
              <SpaceBetween direction="horizontal" size="xxs">
                {version.stages.map((stage) => (
                  <Badge key={stage}>{stage}</Badge>
                ))}
              </SpaceBetween>
            ) : (
              EMPTY_VALUE
            ),
        },
        {
          id: 'lastAccessedDate',
          header: 'Last accessed date',
          cell: (version) => formatUtcDate(version.lastAccessedDate),
        },
        {
          id: 'createdDate',
          header: 'Created on (UTC)',
          cell: (version) => formatUtcDateTime(version.createdDate),
        },
      ]}
      empty={<EmptyState title="No versions" description="This secret has no versions." />}
    />
  );
}
