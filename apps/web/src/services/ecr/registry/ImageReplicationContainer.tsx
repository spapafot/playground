import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { regionName } from '../../secretsmanager/replica-regions';
import { useImageReplication, type ReplicationStatus } from './registry-queries';
import { replicationStatusLabel } from './replication-model';

interface ImageReplicationContainerProps {
  repositoryName: string;
  digest: string;
}

/** Where the registry's replication rules copied an image to. */
export function ImageReplicationContainer({
  repositoryName,
  digest,
}: ImageReplicationContainerProps) {
  const { data: statuses, error, refetch } = useImageReplication(repositoryName, digest);

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="replication status"
          onRetry={() => void refetch()}
        />
      );
    }
    if (!statuses) return <LoadingState text="Loading replication status" />;
    if (statuses.length === 0) return 'No replication rule applied to this image.';
    return (
      <Table<ReplicationStatus>
        variant="embedded"
        items={statuses}
        ariaLabels={{ tableLabel: 'Replication status' }}
        columnDefinitions={[
          {
            id: 'region',
            header: 'Destination Region',
            cell: ({ region }) => `${regionName(region)} ${region}`,
            isRowHeader: true,
          },
          { id: 'account', header: 'Account ID', cell: ({ registryId }) => registryId },
          {
            id: 'status',
            header: 'Status',
            cell: ({ status, failureCode }) => {
              const { type, label } = replicationStatusLabel(status);
              return (
                <StatusIndicator type={type}>
                  {failureCode ? `${label}: ${failureCode}` : label}
                </StatusIndicator>
              );
            },
          },
        ]}
      />
    );
  }

  return (
    <Container header={<Header variant="h2">Replication status</Header>}>
      {renderContent()}
    </Container>
  );
}
