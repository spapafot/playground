import Box from '@cloudscape-design/components/box';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import type { ApiError } from '../../../api/client';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useSplitPanel } from '../../../shell/split-panel';
import { cloudformationPaths, nameFromId } from '../cloudformation-paths';
import type { ChangeSetDetail, ResourceChange } from '../cloudformation-types';
import { ListTable } from '../components/ListTable';
import { Pill } from '../components/Pill';
import { isUnfinished } from './change-set-state';
import { ResourceDiff } from './ResourceDiff';

type DiffView = 'json' | 'table';

function keyOf({ logicalResourceId }: ResourceChange): string {
  return logicalResourceId ?? '';
}

/** The nested stack's own change set, which is on the page of that stack. */
function NestedChangeSet({ change }: { change: ResourceChange }) {
  const { changeSetId, physicalResourceId } = change;
  if (!changeSetId) return EMPTY_VALUE;
  const name = nameFromId(changeSetId);
  if (!physicalResourceId) return name;
  return (
    <RouterLink href={cloudformationPaths.changeSet(physicalResourceId, changeSetId)}>
      {name}
    </RouterLink>
  );
}

function PropertyTable({ change }: { change: ResourceChange }) {
  return (
    <Table
      variant="embedded"
      items={change.details ?? []}
      wrapLines
      resizableColumns
      ariaLabels={{ tableLabel: 'Property changes' }}
      columnDefinitions={[
        {
          id: 'property',
          header: 'Property',
          cell: ({ target }) =>
            target?.path ?? ([target?.attribute, target?.name].filter(Boolean).join('/') || '-'),
          isRowHeader: true,
          width: 260,
        },
        {
          id: 'changeType',
          header: 'Change type',
          cell: ({ target }) => target?.attributeChangeType ?? EMPTY_VALUE,
          width: 130,
        },
        {
          id: 'before',
          header: 'Previous value',
          cell: ({ target }) => target?.beforeValue ?? EMPTY_VALUE,
          width: 260,
        },
        {
          id: 'after',
          header: 'New value',
          cell: ({ target }) => target?.afterValue ?? EMPTY_VALUE,
          width: 260,
        },
        {
          id: 'recreation',
          header: 'Requires recreation',
          cell: ({ target }) => target?.requiresRecreation ?? EMPTY_VALUE,
          width: 180,
        },
        {
          id: 'cause',
          header: 'Caused by',
          cell: ({ causingEntity, changeSource }) => causingEntity ?? changeSource ?? EMPTY_VALUE,
          width: 200,
        },
      ]}
      empty={<Box color="inherit">CloudFormation named no property for this change.</Box>}
    />
  );
}

interface ResourceChangesTabProps {
  changeSet: ChangeSetDetail;
  error: ApiError | null;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
}

export function ResourceChangesTab({
  changeSet,
  error,
  isFetching,
  refetch,
}: ResourceChangesTabProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [view, setView] = useState<DiffView>('json');
  const changes = changeSet.changes.flatMap(({ resourceChange }) => resourceChange ?? []);
  const selected = changes.find((change) => keyOf(change) === selectedKey);

  const { setOpen } = useSplitPanel(
    selected
      ? {
          header: `Logical ID: ${keyOf(selected)}`,
          content: (
            <SpaceBetween size="m">
              <Box float="right">
                <SegmentedControl
                  label="View of the change"
                  selectedId={view}
                  options={[
                    { id: 'json', text: 'JSON view' },
                    { id: 'table', text: 'Table view' },
                  ]}
                  onChange={({ detail }) => setView(detail.selectedId as DiffView)}
                />
              </Box>
              {view === 'json' ? (
                <ResourceDiff
                  before={selected.beforeContext ?? null}
                  after={selected.afterContext ?? null}
                />
              ) : (
                <PropertyTable change={selected} />
              )}
            </SpaceBetween>
          ),
        }
      : {
          header: 'No resource change selected',
          content: <Box>Choose a resource change to see its properties before and after.</Box>,
        },
  );

  return (
    <ListTable
      title="Resource changes"
      label="changes"
      description="These are the changes made to the resources in your template. Choose a resource to inspect the property-level diff across resource states."
      source={{ data: changes, error, isFetching, refetch }}
      columns={[
        {
          id: 'logicalId',
          header: 'Logical ID',
          cell: keyOf,
          sortingField: 'logicalResourceId',
          isRowHeader: true,
          width: 200,
        },
        {
          id: 'action',
          header: 'Action',
          cell: ({ action }) => (action ? <Pill>{action}</Pill> : EMPTY_VALUE),
          sortingField: 'action',
          width: 130,
        },
        {
          id: 'type',
          header: 'Resource type',
          cell: ({ resourceType }) => resourceType ?? EMPTY_VALUE,
          sortingField: 'resourceType',
          width: 220,
        },
        {
          id: 'replacement',
          header: 'Replacement',
          cell: ({ replacement }) => replacement ?? EMPTY_VALUE,
          sortingField: 'replacement',
          width: 150,
        },
        {
          id: 'nested',
          header: 'Nested change set',
          cell: (change) => <NestedChangeSet change={change} />,
          width: 200,
        },
        {
          id: 'policy',
          header: 'Policy action',
          cell: ({ policyAction }) => policyAction ?? EMPTY_VALUE,
          sortingField: 'policyAction',
          width: 160,
        },
      ]}
      getKey={keyOf}
      getSearchTexts={({ logicalResourceId, action, resourceType, replacement }) => [
        logicalResourceId ?? null,
        action ?? null,
        resourceType ?? null,
        replacement ?? null,
      ]}
      searchPlaceholder="Find changes"
      emptyTitle={isUnfinished(changeSet) ? 'No changes yet' : 'No changes'}
      emptyDescription={
        isUnfinished(changeSet)
          ? 'CloudFormation still creates the change set.'
          : 'No resource changes to display'
      }
      selection={{
        selectedKey,
        onSelect: (key) => {
          setSelectedKey(key);
          setOpen(true);
        },
      }}
    />
  );
}
