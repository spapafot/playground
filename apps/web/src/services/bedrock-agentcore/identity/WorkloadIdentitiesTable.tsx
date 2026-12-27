import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { identityPaths } from './identity-paths';
import { useDeleteWorkloadIdentity, useWorkloadIdentities } from './identity-queries';
import type { WorkloadIdentitySummary } from './identity-types';

const COLUMNS: TableProps.ColumnDefinition<WorkloadIdentitySummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => <RouterLink href={identityPaths.workloadIdentity(name)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
    width: 300,
  },
  { id: 'arn', header: 'ARN', cell: ({ arn }) => arn, sortingField: 'arn' },
];

/** Built without a capture. */
export function WorkloadIdentitiesTable() {
  const navigate = useNavigate();
  const deleteIdentity = useDeleteWorkloadIdentity();
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const createButton = (
    <Button onClick={() => navigate(identityPaths.createWorkloadIdentity)}>
      Create workload identity
    </Button>
  );

  return (
    <>
      <ResourceTable
        title="Workload identities"
        description="The identities of agents that run outside AgentCore. With one, an agent gets the tokens and API keys of Outbound Auth. The list also shows the identities that AgentCore makes for agents, harnesses and gateways. The emulator keeps them when the agent, harness or gateway is deleted."
        variant="container"
        query={useWorkloadIdentities()}
        columnDefinitions={COLUMNS}
        getKey={({ name }) => name}
        getName={({ name }) => name}
        getSearchTexts={({ name, arn }) => [name, arn]}
        emptyTitle="No workload identities"
        emptyDescription="No workload identities to display."
        emptyAction={createButton}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              ariaLabel="Delete workload identity"
              onClick={() => selected && setDeletingName(selected.name)}
            >
              Delete
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {deletingName !== null && (
        <DeleteResourceModal
          resourceType="workload identity"
          name={deletingName}
          deletion={deleteIdentity}
          variables={deletingName}
          onDismiss={() => setDeletingName(null)}
        />
      )}
    </>
  );
}
