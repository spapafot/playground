import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { ServiceIcon } from '../../../components/ServiceIcon';
import { SERVICE_ICONS } from '../../../components/service-icons';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { queueNameFromArn } from '../lambda-format';
import { externalPaths, lambdaPaths } from '../lambda-paths';
import { useDeleteEventSourceMappings, useEventSourceMappings } from '../lambda-queries';
import type { EventSourceMapping, FunctionDetail } from '../lambda-types';
import { EditTriggerModal } from './EditTriggerModal';
import { isTriggerActive } from './trigger-form';

const PAGE_SIZE = 10;
const TRIGGER_ICON_SIZE = 16;

function DetailLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li>
      {label}: <b>{children}</b>
    </li>
  );
}

function NoneValue() {
  return <i>None</i>;
}

function TriggerCell({ mapping }: { mapping: EventSourceMapping }) {
  const sourceArn = mapping.eventSourceArn ?? '';
  const queueName = queueNameFromArn(sourceArn);
  return (
    <div className="lambda-trigger-cell">
      <span className="lambda-trigger-source">
        <ServiceIcon icon={SERVICE_ICONS.sqs} size={TRIGGER_ICON_SIZE} />
        <span>
          <b>SQS: </b>
          <RouterLink href={externalPaths.sqsQueue(queueName)}>{queueName}</RouterLink>
        </span>
      </span>
      <Box variant="small" color="text-body-secondary">
        {sourceArn}
      </Box>
      <span>
        state: <b>{mapping.state ?? EMPTY_VALUE}</b>
      </span>
      <ExpandableSection headerText="Details" headerAriaLabel={`Details for ${queueName}.`}>
        <ul className="lambda-trigger-details">
          <DetailLine label="Activate trigger">
            {isTriggerActive(mapping) ? 'Yes' : 'No'}
          </DetailLine>
          <DetailLine label="Batch size">{mapping.batchSize ?? EMPTY_VALUE}</DetailLine>
          <DetailLine label="Batch window">
            {mapping.maximumBatchingWindowInSeconds ? (
              mapping.maximumBatchingWindowInSeconds
            ) : (
              <NoneValue />
            )}
          </DetailLine>
          <DetailLine label="Event source mapping ARN">
            {mapping.eventSourceMappingArn ?? EMPTY_VALUE}
          </DetailLine>
          <DetailLine label="Maximum concurrency">
            {mapping.maximumConcurrency ?? <NoneValue />}
          </DetailLine>
          <DetailLine label="Report batch item failures">
            {mapping.reportBatchItemFailures ? 'Yes' : 'No'}
          </DetailLine>
          <DetailLine label="UUID">{mapping.uuid}</DetailLine>
        </ul>
      </ExpandableSection>
    </div>
  );
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<EventSourceMapping>[] = [
  { id: 'trigger', header: 'Trigger', cell: (item) => <TriggerCell mapping={item} /> },
];

export function TriggersSection({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const { data, error, isPending, isFetching, refetch } = useEventSourceMappings(functionName);
  const deleteMappings = useDeleteEventSourceMappings(functionName);
  const [openModal, setOpenModal] = useState<'edit' | 'delete' | null>(null);
  const goToAddTrigger = () => navigate(lambdaPaths.addTrigger(functionName));

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(data ?? [], {
      filtering: {
        filteringFunction: (item, text) =>
          (item.eventSourceArn ?? '').toLowerCase().includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No triggers"
            description="No triggers are configured."
            action={<Button onClick={goToAddTrigger}>Add trigger</Button>}
          />
        ),
        noMatch: <EmptyState title="No matches" description="No triggers match the search." />,
      },
      pagination: { pageSize: PAGE_SIZE },
      selection: { trackBy: 'uuid' },
    });
  const selected = collectionProps.selectedItems ?? [];

  function confirmDelete(): void {
    deleteMappings.mutate(
      selected.map((item) => item.uuid),
      {
        onSuccess: (result) => {
          if (result.deleted.length > 0) {
            notify({
              type: 'success',
              content:
                result.deleted.length === 1
                  ? 'The trigger was successfully deleted.'
                  : `${result.deleted.length} triggers were successfully deleted.`,
            });
          }
          for (const failure of result.failures) {
            notify({
              type: 'error',
              header: 'Failed to delete the trigger',
              content: failure.error.message,
            });
          }
          actions.setSelectedItems([]);
        },
        onSettled: () => setOpenModal(null),
      },
    );
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="triggers" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="multi"
        trackBy="uuid"
        loading={isPending}
        loadingText="Loading triggers"
        wrapLines
        ariaLabels={{
          tableLabel: 'Triggers',
          selectionGroupLabel: 'Trigger selection',
          allItemsSelectionLabel: () => 'Select all items',
          itemSelectionLabel: (_selection, item) =>
            `Select ${queueNameFromArn(item.eventSourceArn ?? '')}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${data?.length ?? 0})`}
            info={<InfoLink topic="Triggers" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh triggers"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button disabled={selected.length !== 1} onClick={() => setOpenModal('edit')}>
                  Edit
                </Button>
                <Button disabled={selected.length === 0} onClick={() => setOpenModal('delete')}>
                  Delete
                </Button>
                <Button onClick={goToAddTrigger}>Add trigger</Button>
              </SpaceBetween>
            }
          >
            Triggers
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search for triggers"
            filteringAriaLabel="Search for triggers"
            countText={`${filteredItemsCount ?? 0} matches`}
          />
        }
        pagination={<Pagination {...paginationProps} />}
      />
      {openModal === 'edit' && selected[0] && (
        <EditTriggerModal
          functionName={functionName}
          mapping={selected[0]}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal === 'delete' && selected.length > 0 && (
        <ConfirmModal
          title={selected.length === 1 ? 'Delete trigger' : `Delete ${selected.length} triggers`}
          confirmLabel="Delete"
          loading={deleteMappings.isPending}
          onConfirm={confirmDelete}
          onDismiss={() => setOpenModal(null)}
        >
          The function stops receiving events from{' '}
          {selected.map((item) => queueNameFromArn(item.eventSourceArn ?? '')).join(', ')}. The
          queues themselves are not deleted.
        </ConfirmModal>
      )}
    </SpaceBetween>
  );
}
