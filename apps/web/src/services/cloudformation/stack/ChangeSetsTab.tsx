import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatTime } from '../cloudformation-format';
import { cloudformationPaths } from '../cloudformation-paths';
import { useChangeSets } from '../cloudformation-queries';
import type { ChangeSetSummary, StackDetail } from '../cloudformation-types';
import { ListTable } from '../components/ListTable';
import { StackStatus } from '../components/StackStatus';
import { executionBlocker } from '../change-set/change-set-state';
import { DeleteChangeSetModal } from '../dialogs/DeleteChangeSetModal';
import { ExecuteChangeSetModal } from '../dialogs/ExecuteChangeSetModal';
import { updateBlocker } from '../stack-status';

export function ChangeSetsTab({ stack }: { stack: StackDetail }) {
  const query = useChangeSets(stack);
  const followLink = useFollowLink();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The change set of the open dialog: the refreshed list can drop its row
  const [dialog, setDialog] = useState<{
    kind: 'delete' | 'execute';
    changeSet: ChangeSetSummary;
  } | null>(null);
  const selected = query.data?.find(({ id }) => id === selectedId);
  const executeReason = selected ? executionBlocker(selected) : null;
  const createReason = updateBlocker(stack);

  return (
    <>
      <ListTable
        title="Change sets"
        label="change sets"
        description="A change set is a preview of how the stack will be configured before starting a stack update. This allows you to examine configuration changes before executing the change set."
        source={query}
        columns={[
          {
            id: 'name',
            header: 'Name',
            cell: ({ id, name }) => (
              <RouterLink href={cloudformationPaths.changeSet(stack.id, id)}>{name}</RouterLink>
            ),
            sortingField: 'name',
            isRowHeader: true,
            width: 280,
          },
          {
            id: 'createdTime',
            header: 'Created time',
            cell: ({ createdTime }) => formatTime(createdTime),
            sortingField: 'createdTime',
            width: 230,
          },
          {
            id: 'status',
            header: 'Status',
            cell: ({ status }) => <StackStatus status={status} />,
            sortingField: 'status',
            width: 200,
          },
          {
            id: 'description',
            header: 'Description',
            cell: ({ description }) => description ?? EMPTY_VALUE,
            sortingField: 'description',
            width: 300,
          },
        ]}
        defaultSorting={{ columnId: 'createdTime', isDescending: true }}
        getKey={({ id }) => id}
        getSearchTexts={({ name, description, status }) => [name, description, status]}
        searchPlaceholder="Search change sets"
        emptyTitle="Empty change sets"
        emptyDescription="No change sets to display"
        selection={{ selectedKey: selectedId, onSelect: setSelectedId }}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setDialog({ kind: 'delete', changeSet: selected })}
            >
              Delete change set
            </Button>
            <Button
              disabled={!selected || executeReason !== null}
              disabledReason={executeReason ?? undefined}
              onClick={() => selected && setDialog({ kind: 'execute', changeSet: selected })}
            >
              Execute change set
            </Button>
            <Button
              disabled={createReason !== null}
              disabledReason={createReason ?? undefined}
              href={cloudformationPaths.createChangeSet(stack.id)}
              onFollow={followLink}
            >
              Create change set
            </Button>
          </SpaceBetween>
        }
      />
      {dialog?.kind === 'delete' && (
        <DeleteChangeSetModal
          stackId={stack.id}
          changeSet={dialog.changeSet}
          onDismiss={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'execute' && (
        <ExecuteChangeSetModal
          stack={stack}
          changeSetId={dialog.changeSet.id}
          changeSetName={dialog.changeSet.name}
          onDismiss={() => setDialog(null)}
        />
      )}
    </>
  );
}
