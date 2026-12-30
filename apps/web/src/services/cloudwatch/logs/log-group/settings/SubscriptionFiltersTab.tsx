import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ArnLink } from '../../../../../components/ArnLink';
import { DeleteResourceModal } from '../../../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../../../config';
import { formatDateTime } from '../../../../../utils/format';
import { CreateSubscriptionFilterModal } from './CreateSubscriptionFilterModal';
import { useDeleteSubscriptionFilter, useSubscriptionFilters } from './log-settings-queries';
import type { SubscriptionFilter } from './log-settings-types';
import {
  DESTINATION_LABELS,
  destinationKindOf,
  type SubscriptionDestinationKind,
} from './subscription-filter-form';

const CREATE_ITEMS = (Object.keys(DESTINATION_LABELS) as SubscriptionDestinationKind[]).map(
  (kind) => ({ id: kind, text: `Create ${DESTINATION_LABELS[kind]} subscription filter` }),
);

const DISTRIBUTION_LABELS: Record<string, string> = {
  ByLogStream: 'By log stream',
  Random: 'Random',
};

export function SubscriptionFiltersTab({ logGroupName }: { logGroupName: string }) {
  const query = useSubscriptionFilters(logGroupName);
  const deletion = useDeleteSubscriptionFilter(logGroupName);
  const [creating, setCreating] = useState<SubscriptionDestinationKind | null>(null);
  // The filter as it was opened, so the dialog stays with its error when the filter is gone
  const [editing, setEditing] = useState<SubscriptionFilter | null>(null);
  const editingKind = editing ? destinationKindOf(editing.destinationType) : null;
  const [deleting, setDeleting] = useState<string | null>(null);
  const createDropdown = (
    <ButtonDropdown
      items={CREATE_ITEMS}
      onItemClick={({ detail }) => setCreating(detail.id as SubscriptionDestinationKind)}
    >
      Create
    </ButtonDropdown>
  );

  return (
    <>
      <ResourceTable<SubscriptionFilter>
        title="Subscription filters"
        variant="container"
        query={query}
        isSelectable
        getKey={(filter) => filter.name}
        getName={(filter) => filter.name}
        getSearchTexts={(filter) => [filter.name, filter.filterPattern, filter.destinationArn]}
        emptyTitle="No subscription filters"
        emptyDescription="Subscription filters send matching log events to a Lambda function or a stream."
        emptyAction={createDropdown}
        columnDefinitions={[
          { id: 'name', header: 'Name', cell: (filter) => filter.name, sortingField: 'name' },
          {
            id: 'pattern',
            header: 'Filter pattern',
            cell: (filter) => filter.filterPattern || EMPTY_VALUE,
          },
          {
            id: 'destination',
            header: 'Destination ARN',
            cell: (filter) => <ArnLink arn={filter.destinationArn} />,
          },
          { id: 'type', header: 'Destination type', cell: (filter) => filter.destinationType },
          {
            id: 'distribution',
            header: 'Distribution',
            cell: (filter) =>
              filter.destinationType === 'Kinesis'
                ? (DISTRIBUTION_LABELS[filter.distribution] ?? filter.distribution)
                : EMPTY_VALUE,
          },
          {
            id: 'created',
            header: 'Creation time',
            cell: (filter) => formatDateTime(filter.creationTime),
          },
        ]}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => selected && setDeleting(selected.name)}>
              Delete
            </Button>
            <Button
              disabled={!selected || destinationKindOf(selected.destinationType) === null}
              onClick={() => selected && setEditing(selected)}
            >
              Edit
            </Button>
            {createDropdown}
          </SpaceBetween>
        )}
      />
      {creating && (
        <CreateSubscriptionFilterModal
          logGroupName={logGroupName}
          kind={creating}
          onDismiss={() => setCreating(null)}
        />
      )}
      {editing && editingKind && (
        <CreateSubscriptionFilterModal
          key={editing.name}
          logGroupName={logGroupName}
          kind={editingKind}
          filter={editing}
          onDismiss={() => setEditing(null)}
        />
      )}
      {deleting && (
        <DeleteResourceModal
          resourceType="subscription filter"
          name={deleting}
          deletion={deletion}
          variables={{ name: deleting }}
          onDismiss={() => setDeleting(null)}
        />
      )}
    </>
  );
}
