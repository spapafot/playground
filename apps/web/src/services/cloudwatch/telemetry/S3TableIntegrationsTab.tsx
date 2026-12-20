import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { iamPaths } from '../../iam/iam-paths';
import { S3TableIntegrationSourcesTable } from './S3TableIntegrationSourcesTable';
import { s3TableEncryptionLabel, s3TableIntegrationStatus } from './telemetry-labels';
import { telemetryPaths } from './telemetry-paths';
import { useDeleteS3TableIntegration, useS3TableIntegrations } from './telemetry-queries';
import type { S3TableIntegration } from './telemetry-types';

// The dialog keeps the ARN itself: the refreshed list drops the integration before the delete reports
type OpenModal = { kind: 'delete'; arn: string } | null;

const ONE_INTEGRATION_REASON =
  'An account can have one S3 table integration in each Region. Delete it to create another.';

/** The role's name: the ARN's last segment, after any path. */
function roleName(roleArn: string): string {
  return roleArn.slice(roleArn.lastIndexOf('/') + 1);
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<S3TableIntegration>[] = [
  {
    id: 'arn',
    header: 'Integration ARN',
    cell: (integration) => <CopyableValue label="Integration ARN" value={integration.arn} />,
    sortingField: 'arn',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (integration) => {
      const display = s3TableIntegrationStatus(integration.status);
      return <StatusIndicator type={display.type}>{display.label}</StatusIndicator>;
    },
    sortingField: 'status',
  },
  {
    id: 'destination',
    header: 'Destination table bucket',
    cell: (integration) =>
      integration.destinationTableBucketArn === null ? (
        EMPTY_VALUE
      ) : (
        <CopyableValue
          label="Destination table bucket ARN"
          value={integration.destinationTableBucketArn}
        />
      ),
  },
  {
    id: 'encryption',
    header: 'Encryption',
    cell: (integration) => s3TableEncryptionLabel(integration.encryption.algorithm),
  },
  {
    id: 'role',
    header: 'Service role',
    cell: (integration) =>
      integration.roleArn === '' ? (
        EMPTY_VALUE
      ) : (
        <RouterLink href={iamPaths.role(roleName(integration.roleArn))}>
          {roleName(integration.roleArn)}
        </RouterLink>
      ),
  },
  {
    id: 'created',
    header: 'Created',
    cell: (integration) => formatDateTime(integration.created),
    sortingField: 'created',
  },
];

/** S3 table integrations: CloudWatch Logs data as Apache Iceberg tables in S3 Tables. */
export function S3TableIntegrationsTab() {
  const navigate = useNavigate();
  const integrations = useS3TableIntegrations();
  const deleteIntegration = useDeleteS3TableIntegration();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  // An account has one integration in each Region, so its data sources sit under the list
  const integration = integrations.data?.[0];
  const hasIntegration = integration !== undefined;

  return (
    <>
      <SpaceBetween size="l">
        <ResourceTable<S3TableIntegration>
          variant="container"
          title="S3 table integrations"
          description="An S3 table integration makes your CloudWatch Logs data available as Apache Iceberg tables in Amazon S3 Tables, for analytics tools such as Amazon Athena."
          query={integrations}
          columnDefinitions={COLUMN_DEFINITIONS}
          getKey={(integration) => integration.arn}
          getName={(integration) => integration.arn}
          getSearchTexts={(integration) => [
            integration.arn,
            integration.roleArn,
            integration.destinationTableBucketArn ?? '',
          ]}
          emptyTitle="No S3 table integrations"
          emptyDescription="Create an integration to query your logs with analytics tools that read Apache Iceberg tables."
          emptyAction={
            <Button onClick={() => navigate(telemetryPaths.createS3TableIntegration)}>
              Create S3 table integration
            </Button>
          }
          isSelectable
          renderActions={(selected) => (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!selected}
                onClick={() => selected && setOpenModal({ kind: 'delete', arn: selected.arn })}
              >
                Delete
              </Button>
              <Button
                variant="primary"
                disabled={hasIntegration}
                disabledReason={hasIntegration ? ONE_INTEGRATION_REASON : undefined}
                onClick={() => navigate(telemetryPaths.createS3TableIntegration)}
              >
                Create S3 table integration
              </Button>
            </SpaceBetween>
          )}
        />
        {integration !== undefined && (
          <S3TableIntegrationSourcesTable key={integration.arn} integrationArn={integration.arn} />
        )}
      </SpaceBetween>
      {openModal && (
        <DeleteResourceModal
          resourceType="S3 table integration"
          name={openModal.arn}
          deletion={deleteIntegration}
          variables={openModal.arn}
          onDismiss={() => setOpenModal(null)}
        >
          CloudWatch Logs stops delivering log events to its tables.
        </DeleteResourceModal>
      )}
    </>
  );
}
