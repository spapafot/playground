import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { ResourceTable } from '../../../components/ResourceTable';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { AssociateDataSourceModal } from './AssociateDataSourceModal';
import { s3TableDataSourceStatus } from './telemetry-labels';
import {
  useDisassociateS3TableIntegrationSource,
  useS3TableIntegrationSources,
} from './telemetry-queries';
import type { S3TableIntegrationDataSource } from './telemetry-types';

const REMOVE_CONFIRMATION = 'remove';
const DATA_SOURCE_REMOVING = 'DATA_SOURCE_DELETE_IN_PROGRESS';

// The dialog keeps the data source itself: the refreshed list changes it before the remove reports
type OpenModal =
  | { kind: 'associate' }
  | { kind: 'remove'; source: Pick<S3TableIntegrationDataSource, 'identifier' | 'name' | 'type'> }
  | null;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<S3TableIntegrationDataSource>[] = [
  {
    id: 'name',
    header: 'Data source name',
    cell: (source) => source.name || EMPTY_VALUE,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Data source type',
    cell: (source) => source.type || EMPTY_VALUE,
    sortingField: 'type',
  },
  {
    id: 'status',
    header: 'Status',
    cell: (source) => {
      const display = s3TableDataSourceStatus(source.status);
      return <StatusIndicator type={display.type}>{display.label}</StatusIndicator>;
    },
    sortingField: 'status',
  },
  {
    id: 'reason',
    header: 'Status reason',
    cell: (source) => source.statusReason ?? EMPTY_VALUE,
  },
  {
    id: 'created',
    header: 'Associated',
    cell: (source) => formatDateTime(source.created),
    sortingField: 'created',
  },
];

interface S3TableIntegrationSourcesTableProps {
  integrationArn: string;
}

/** Built without a capture: the data sources of the console's "Manage S3 Table Integration". */
export function S3TableIntegrationSourcesTable({
  integrationArn,
}: S3TableIntegrationSourcesTableProps) {
  const sources = useS3TableIntegrationSources(integrationArn);
  const disassociate = useDisassociateS3TableIntegrationSource(integrationArn);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  function confirmRemove(source: { identifier: string; name: string; type: string }): void {
    disassociate.mutate(source.identifier, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `Data source ${source.name} (${source.type}) was removed from the S3 table integration.`,
        }),
      onError: (error) => reportError(error, 'Failed to remove data source'),
      onSettled: () => setOpenModal(null),
    });
  }

  const associateButton = (
    <Button onClick={() => setOpenModal({ kind: 'associate' })}>Associate data source</Button>
  );

  return (
    <>
      <ResourceTable<S3TableIntegrationDataSource>
        variant="container"
        title="Data sources"
        description="CloudWatch Logs delivers the log events of these data sources to the integration's tables, from the time each one is associated."
        query={sources}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={(source) => source.identifier}
        getName={(source) => `${source.name} ${source.type}`}
        getSearchTexts={(source) => [source.name, source.type]}
        emptyTitle="No data sources"
        emptyDescription="Associate a data source to deliver its log events to the integration's tables."
        emptyAction={associateButton}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={selected === undefined || selected.status === DATA_SOURCE_REMOVING}
              onClick={() =>
                selected !== undefined && setOpenModal({ kind: 'remove', source: selected })
              }
            >
              Remove
            </Button>
            <Button variant="primary" onClick={() => setOpenModal({ kind: 'associate' })}>
              Associate data source
            </Button>
          </SpaceBetween>
        )}
      />
      {openModal?.kind === 'associate' && (
        <AssociateDataSourceModal
          integrationArn={integrationArn}
          associated={sources.data ?? []}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'remove' && (
        <TypedConfirmationModal
          visible
          title="Remove data source"
          confirmationText={REMOVE_CONFIRMATION}
          fieldLabel={`To confirm, type "${REMOVE_CONFIRMATION}" in the field.`}
          confirmLabel="Remove"
          loading={disassociate.isPending}
          onConfirm={() => confirmRemove(openModal.source)}
          onDismiss={() => setOpenModal(null)}
        >
          Remove data source{' '}
          <b>
            {openModal.source.name} ({openModal.source.type})
          </b>{' '}
          from the S3 table integration? CloudWatch Logs stops delivering its log events and deletes
          its data from the integration&apos;s tables. You can&apos;t undo this action.
        </TypedConfirmationModal>
      )}
    </>
  );
}
