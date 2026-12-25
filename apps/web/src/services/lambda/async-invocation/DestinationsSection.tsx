import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { ResourceLink } from '../components/ResourceLink';
import { lambdaPaths } from '../lambda-paths';
import { describeResource, resourceName } from '../resource-links';
import {
  useDeleteDestination,
  useDestinations,
  type FunctionDestination,
} from './async-invocation-api';

const CONDITION_LABELS = { OnSuccess: 'On success', OnFailure: 'On failure' };

/** A function has at most one destination per source and condition. */
function keyOf({ condition, eventSourceMappingUuid }: FunctionDestination): string {
  return `${eventSourceMappingUuid ?? 'async'}-${condition}`;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<FunctionDestination>[] = [
  {
    id: 'destination',
    header: 'Destination',
    cell: (item) => <ResourceLink arn={item.destinationArn} />,
    isRowHeader: true,
  },
  {
    id: 'type',
    header: 'Type',
    cell: (item) => describeResource(item.destinationArn)?.serviceName ?? EMPTY_VALUE,
  },
  {
    id: 'source',
    header: 'Source',
    cell: (item) =>
      item.eventSourceArn ? <ResourceLink arn={item.eventSourceArn} /> : 'Asynchronous invocation',
  },
  { id: 'condition', header: 'Condition', cell: (item) => CONDITION_LABELS[item.condition] },
];

/** Configuration > Destinations, of the function or of one published version. */
export function DestinationsSection({
  functionName,
  version,
}: {
  functionName: string;
  version?: string;
}) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data, error, isPending, refetch } = useDestinations(functionName, version);
  const deleteDestination = useDeleteDestination(functionName, version);
  const [deleting, setDeleting] = useState<FunctionDestination | null>(null);
  const goToAdd = () => navigate(lambdaPaths.addDestination(functionName, version));
  const { items, actions, collectionProps } = useCollection(data ?? [], {
    filtering: {
      empty: (
        <EmptyState
          title="No destinations"
          description="No destinations are configured."
          action={<Button onClick={goToAdd}>Add destination</Button>}
        />
      ),
    },
    selection: { trackBy: keyOf },
  });
  const selectedKeys = collectionProps.selectedItems?.map(keyOf) ?? [];
  const selected = data?.find((destination) => selectedKeys.includes(keyOf(destination)));

  function confirmDelete({ condition, eventSourceMappingUuid }: FunctionDestination): void {
    deleteDestination.mutate(
      { condition, eventSourceMappingUuid },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'The destination was successfully removed.' });
          actions.setSelectedItems([]);
        },
        onError: (failure) => reportError(failure, 'Failed to remove the destination'),
        onSettled: () => setDeleting(null),
      },
    );
  }

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="destinations"
        onRetry={() => void refetch()}
      />
    );
  }
  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        selectionType="single"
        trackBy={keyOf}
        loading={isPending}
        loadingText="Loading destinations"
        ariaLabels={{
          tableLabel: 'Destinations',
          selectionGroupLabel: 'Destination selection',
          itemSelectionLabel: (_selection, item) =>
            `Select ${resourceName(item.destinationArn)}, ${CONDITION_LABELS[item.condition]}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${data?.length ?? 0})`}
            info={<InfoLink topic="Destinations" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
                  Remove
                </Button>
                <Button onClick={goToAdd}>Add destination</Button>
              </SpaceBetween>
            }
          >
            Destinations
          </Header>
        }
      />
      {deleting && (
        <ConfirmModal
          title="Remove destination"
          confirmLabel="Remove"
          loading={deleteDestination.isPending}
          onConfirm={() => confirmDelete(deleting)}
          onDismiss={() => setDeleting(null)}
        >
          {`${functionName} stops sending invocation records to ${resourceName(deleting.destinationArn)}. The resource itself is not deleted.`}
        </ConfirmModal>
      )}
    </>
  );
}
