import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../tools/components/StatusCell';
import { isSettling, NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import { AssociateGatewayModal } from './AssociateGatewayModal';
import { DeletePolicyEngineModal } from './DeletePolicyEngineModal';
import { policyPaths } from './policy-paths';
import { usePolicyEngines } from './policy-queries';
import type { PolicyEngine } from './policy-types';

const COLUMNS: TableProps.ColumnDefinition<PolicyEngine>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ id, name }) => <RouterLink href={policyPaths.engine(id)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
    width: 260,
  },
  {
    id: 'id',
    header: 'Policy engine ID',
    cell: ({ id }) => id,
    sortingField: 'id',
    width: 260,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => description ?? EMPTY_VALUE,
    sortingField: 'description',
    width: 360,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => <StatusCell status={status} />,
    sortingField: 'status',
    width: 140,
  },
  {
    id: 'updatedAt',
    header: 'Last updated date',
    cell: ({ updatedAt }) => formatDateTime(updatedAt),
    sortingField: 'updatedAt',
    width: 220,
  },
];

export function PolicyEnginesTable() {
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState<PolicyEngine | null>(null);
  const [associating, setAssociating] = useState<PolicyEngine | null>(null);

  function createButton(variant: 'normal' | 'primary') {
    return (
      <Button variant={variant} onClick={() => navigate(policyPaths.createEngine)}>
        Create policy engine
      </Button>
    );
  }

  return (
    <>
      <ResourceTable
        title="Policy engines"
        description="Policy engines are collections of policies that are evaluated together to authorize an agent's interactions with tools."
        info={<InfoLink topic="Policy engines" />}
        variant="container"
        query={usePolicyEngines()}
        columnDefinitions={COLUMNS}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name, description }) => [id, name, description ?? '']}
        emptyTitle="No policy engines available"
        emptyDescription=""
        emptyAction={createButton('normal')}
        defaultSorting={{ columnId: 'updatedAt', isDescending: true }}
        isSelectable
        renderActions={(selected) => {
          const isBusy = selected !== undefined && isSettling(selected.status);
          const state = {
            disabled: !selected || isBusy,
            disabledReason: isBusy ? NO_CHANGE_WHILE_SETTLING : undefined,
          };
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button {...state} onClick={() => selected && setDeleting(selected)}>
                Delete
              </Button>
              <Button {...state} onClick={() => selected && setAssociating(selected)}>
                Associate Gateway
              </Button>
              {createButton('primary')}
            </SpaceBetween>
          );
        }}
      />
      {deleting && (
        <DeletePolicyEngineModal engine={deleting} onDismiss={() => setDeleting(null)} />
      )}
      {associating && (
        <AssociateGatewayModal engine={associating} onDismiss={() => setAssociating(null)} />
      )}
    </>
  );
}
