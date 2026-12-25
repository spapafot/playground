import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../tools/components/StatusCell';
import { isSettling, NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import { formatEnforcementMode } from './policy-format';
import { policyPaths } from './policy-paths';
import { useDeletePolicy, usePolicies } from './policy-queries';
import type { Policy, PolicyEngine } from './policy-types';

const COLUMNS: TableProps.ColumnDefinition<Policy>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ id, name, policyEngineId }) => (
      <RouterLink href={policyPaths.policy(policyEngineId, id)}>{name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => description ?? EMPTY_VALUE,
    sortingField: 'description',
  },
  {
    id: 'enforcementMode',
    header: 'Enforcement mode',
    cell: ({ enforcementMode }) => formatEnforcementMode(enforcementMode),
    sortingField: 'enforcementMode',
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => <StatusCell status={status} />,
    sortingField: 'status',
  },
  {
    id: 'updatedAt',
    header: 'Last updated date',
    cell: ({ updatedAt }) => formatDateTime(updatedAt),
    sortingField: 'updatedAt',
  },
];

/** Built without a capture. */
export function PoliciesTable({ engine }: { engine: PolicyEngine }) {
  const navigate = useNavigate();
  const deletePolicy = useDeletePolicy(engine.id);
  const [deleting, setDeleting] = useState<Policy | null>(null);
  const isEngineBusy = isSettling(engine.status);

  return (
    <>
      <ResourceTable
        title="Policies"
        variant="container"
        query={usePolicies(engine.id)}
        columnDefinitions={COLUMNS}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name, description }) => [id, name, description ?? '']}
        emptyTitle="No policies"
        emptyDescription="A policy permits or forbids the calls of agents to tools."
        isSelectable
        renderActions={(selected) => {
          const isBusy = selected !== undefined && isSettling(selected.status);
          const state = {
            disabled: !selected || isBusy,
            disabledReason: isBusy ? NO_CHANGE_WHILE_SETTLING : undefined,
          };
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                {...state}
                onClick={() => selected && navigate(policyPaths.editPolicy(engine.id, selected.id))}
              >
                Edit
              </Button>
              <Button {...state} onClick={() => selected && setDeleting(selected)}>
                Delete
              </Button>
              <Button
                variant="primary"
                disabled={isEngineBusy}
                disabledReason={isEngineBusy ? NO_CHANGE_WHILE_SETTLING : undefined}
                onClick={() => navigate(policyPaths.createPolicy(engine.id))}
              >
                Create policy
              </Button>
            </SpaceBetween>
          );
        }}
      />
      {deleting && (
        <DeleteResourceModal
          resourceType="policy"
          name={deleting.name}
          deletion={deletePolicy}
          variables={deleting.id}
          onDismiss={() => setDeleting(null)}
        />
      )}
    </>
  );
}
