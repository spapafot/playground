import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { QueryState } from '../components/QueryState';
import { ResourceLink } from '../components/ResourceLink';
import { ResourceListPage } from '../components/ResourceListPage';
import { ResourceTagsTable } from '../components/ResourceTagsTable';
import { formatRelativeTime, functionNameFromArn } from '../lambda-format';
import { lambdaPaths } from '../lambda-paths';
import type { EventSourceMapping } from '../lambda-types';
import { resourceName } from '../resource-links';
import { describeMapping } from './describe-trigger';
import { isTriggerActive } from './poller-form';
import {
  useAllEventSourceMappings,
  useDeleteEventSourceMapping,
  useEventSourceMapping,
  useUpdateEventSourceMapping,
} from './triggers-api';

function FunctionLink({ functionArn }: { functionArn: string | null }) {
  if (!functionArn) return <>{EMPTY_VALUE}</>;
  const functionName = functionNameFromArn(functionArn);
  return <RouterLink href={lambdaPaths.function(functionName)}>{functionName}</RouterLink>;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<EventSourceMapping>[] = [
  {
    id: 'uuid',
    header: 'UUID',
    cell: ({ uuid }) => <RouterLink href={lambdaPaths.eventSourceMapping(uuid)}>{uuid}</RouterLink>,
    sortingField: 'uuid',
    isRowHeader: true,
  },
  {
    id: 'function',
    header: 'Function',
    cell: ({ functionArn }) => <FunctionLink functionArn={functionArn} />,
    sortingField: 'functionArn',
  },
  {
    id: 'source',
    header: 'Event source',
    cell: ({ eventSourceArn }) => <ResourceLink arn={eventSourceArn ?? EMPTY_VALUE} />,
    sortingField: 'eventSourceArn',
  },
  {
    id: 'state',
    header: 'State',
    cell: ({ state }) => state ?? EMPTY_VALUE,
    sortingField: 'state',
  },
  {
    id: 'batchSize',
    header: 'Batch size',
    cell: ({ batchSize }) => batchSize ?? EMPTY_VALUE,
    sortingField: 'batchSize',
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: ({ lastModified }) => formatRelativeTime(lastModified),
    sortingField: 'lastModified',
  },
];

/** "Enable" or "Disable", whichever changes the mapping. */
function ActivationButton({ mapping }: { mapping: EventSourceMapping }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateMapping = useUpdateEventSourceMapping(mapping.uuid);
  const isActive = isTriggerActive(mapping);

  function toggle(): void {
    updateMapping.mutate(
      { enabled: !isActive },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `The event source mapping is being ${isActive ? 'disabled' : 'enabled'}.`,
          }),
        onError: (error) => reportError(error, 'Failed to update the event source mapping'),
      },
    );
  }

  return (
    <Button loading={updateMapping.isPending} onClick={toggle}>
      {isActive ? 'Disable' : 'Enable'}
    </Button>
  );
}

function DeleteMappingModal({
  mapping,
  onDismiss,
  onDeleted,
}: {
  mapping: EventSourceMapping;
  onDismiss: () => void;
  onDeleted?: () => void;
}) {
  const deleteMapping = useDeleteEventSourceMapping();
  return (
    <DeleteResourceModal
      resourceType="event source mapping"
      name={mapping.uuid}
      resourceKey={mapping.uuid}
      mutation={deleteMapping}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      The function stops reading from {resourceName(mapping.eventSourceArn ?? '')}. You can&apos;t
      undo this action.
    </DeleteResourceModal>
  );
}

/** Side navigation > Event source mappings. */
export function EventSourceMappingListPage() {
  const navigate = useNavigate();
  const query = useAllEventSourceMappings();
  const [deleting, setDeleting] = useState<EventSourceMapping | null>(null);
  return (
    <>
      <ResourceListPage
        title="Event source mappings"
        description="An event source mapping reads records from a stream or a queue and invokes a function with batches of them."
        resourceLabel="event source mappings"
        query={query}
        columns={COLUMN_DEFINITIONS}
        rowId={({ uuid }) => uuid}
        searchText={({ uuid, functionArn, eventSourceArn, state }) =>
          [uuid, functionArn, eventSourceArn, state].join(' ')
        }
        defaultSortingField="functionArn"
        createLabel="Create event source mapping"
        createHref={lambdaPaths.createEventSourceMapping}
        rowActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() =>
                selected && navigate(lambdaPaths.editEventSourceMapping(selected.uuid))
              }
            >
              Edit
            </Button>
            <Button disabled={!selected} onClick={() => setDeleting(selected ?? null)}>
              Delete
            </Button>
          </SpaceBetween>
        )}
      />
      {deleting && <DeleteMappingModal mapping={deleting} onDismiss={() => setDeleting(null)} />}
    </>
  );
}

export function EventSourceMappingPage() {
  const { uuid = '' } = useParams();
  const navigate = useNavigate();
  const query = useEventSourceMapping(uuid);
  // Kept outside the query: deleting refetches the mapping into a 404, which would unmount a
  // modal rendered with it before the modal reports success
  const [deleting, setDeleting] = useState<EventSourceMapping | null>(null);
  return (
    <>
      <QueryState
        query={query}
        resourceLabel="event source mapping"
        notFound={{
          name: uuid,
          backHref: lambdaPaths.eventSourceMappings,
          backText: 'Go to Event source mappings',
        }}
      >
        {(mapping) => (
          <SpaceBetween size="l">
            <Header
              variant="h1"
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button onClick={() => setDeleting(mapping)}>Delete</Button>
                  <ActivationButton mapping={mapping} />
                  <Button onClick={() => navigate(lambdaPaths.editEventSourceMapping(uuid))}>
                    Edit
                  </Button>
                </SpaceBetween>
              }
            >
              {uuid}
            </Header>
            <Container header={<Header variant="h2">Event source mapping details</Header>}>
              <KeyValuePairs
                columns={3}
                items={[
                  { label: 'Function', value: <FunctionLink functionArn={mapping.functionArn} /> },
                  {
                    label: 'Event source',
                    value: <ResourceLink arn={mapping.eventSourceArn ?? EMPTY_VALUE} />,
                  },
                  { label: 'State', value: mapping.state ?? EMPTY_VALUE },
                  {
                    label: 'Last processing result',
                    value: mapping.lastProcessingResult ?? EMPTY_VALUE,
                  },
                  { label: 'Last modified', value: formatDateTime(mapping.lastModified) },
                  {
                    label: 'EventCount metrics',
                    value: mapping.metricsEnabled ? 'Enabled' : 'Disabled',
                  },
                  { label: 'Filter criteria', value: mapping.filterPatterns.join(', ') || 'None' },
                  ...describeMapping(mapping).details.filter(({ label }) => label !== 'UUID'),
                ]}
              />
            </Container>
            {mapping.eventSourceMappingArn && (
              <ResourceTagsTable resourceArn={mapping.eventSourceMappingArn} />
            )}
          </SpaceBetween>
        )}
      </QueryState>
      {deleting && (
        <DeleteMappingModal
          mapping={deleting}
          onDismiss={() => setDeleting(null)}
          onDeleted={() => navigate(lambdaPaths.eventSourceMappings)}
        />
      )}
    </>
  );
}
