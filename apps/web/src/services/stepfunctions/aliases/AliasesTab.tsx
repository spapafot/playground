import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { StartExecutionModal, type StartExecutionTarget } from '../executions/StartExecutionModal';
import { PropertyFilterTable } from '../PropertyFilterTable';
import { formatRoutes, formatTime } from '../stepfunctions-format';
import { stepFunctionsPaths } from '../stepfunctions-paths';
import { useAliases, useDeleteAlias } from '../stepfunctions-queries';
import type { Alias } from '../stepfunctions-types';

/** An alias with the texts of its columns, which the filter looks through. */
interface AliasRow extends Alias {
  stateMachineName: string;
  routesText: string;
  createdText: string;
  updatedText: string;
  descriptionText: string;
}

function toRow(stateMachineName: string, alias: Alias): AliasRow {
  return {
    ...alias,
    stateMachineName,
    routesText: formatRoutes(alias.routes),
    createdText: formatTime(alias.createdAt),
    updatedText: formatTime(alias.updatedAt),
    descriptionText: alias.description || EMPTY_VALUE,
  };
}

const COLUMNS = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ stateMachineName, name }: AliasRow) => (
      <RouterLink href={stepFunctionsPaths.alias(stateMachineName, name)}>{name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
    filter: { key: 'name', label: 'Name' },
  },
  {
    id: 'routes',
    header: 'Routing configuration',
    cell: ({ routesText }: AliasRow) => routesText,
    filter: { key: 'routesText', label: 'Routing configuration' },
  },
  {
    id: 'createdAt',
    header: 'Creation date',
    cell: ({ createdText }: AliasRow) => createdText,
    sortingField: 'createdAt',
    filter: { key: 'createdText', label: 'Creation date' },
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: ({ updatedText }: AliasRow) => updatedText,
    sortingField: 'updatedAt',
    filter: { key: 'updatedText', label: 'Last updated' },
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ descriptionText }: AliasRow) => descriptionText,
    filter: { key: 'descriptionText', label: 'Description' },
  },
] as const;

/** The "Aliases" tab. `target` is the state machine that the executions start. */
export function AliasesTab({ target }: { target: StartExecutionTarget }) {
  const { stateMachineName } = target;
  const followLink = useFollowLink();
  const aliases = useAliases(stateMachineName);
  const deletion = useDeleteAlias(stateMachineName);
  const [dialog, setDialog] = useState<{ kind: 'delete' | 'start'; aliasName: string } | null>(
    null,
  );
  const rows = useMemo(
    () => aliases.data?.map((alias) => toRow(stateMachineName, alias)),
    [aliases.data, stateMachineName],
  );
  const closeDialog = () => setDialog(null);
  const createButton = (variant?: 'primary') => (
    <Button
      variant={variant}
      href={stepFunctionsPaths.createAlias(stateMachineName)}
      onFollow={followLink}
    >
      Create new alias
    </Button>
  );

  return (
    <SpaceBetween size="m">
      <ExpandableSection variant="container" headerText="How aliases work" defaultExpanded>
        An alias is a pointer that routes traffic to one or two versions of the same state machine.
        You can use aliases to implement blue/green, canary, and rolling deployment strategies
        without updating your application code to reference a new state machine ARN.
      </ExpandableSection>
      <PropertyFilterTable<AliasRow>
        title="Aliases"
        query={aliases}
        rows={rows}
        columns={COLUMNS}
        getKey={({ name }) => name}
        selectionType="single"
        newestFirstBy="createdAt"
        emptyTitle="No aliases"
        emptyDescription="There are no aliases to show."
        emptyAction={createButton()}
        renderActions={([selected]) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              href={selected && stepFunctionsPaths.alias(stateMachineName, selected.name)}
              onFollow={followLink}
            >
              View details
            </Button>
            <Button
              disabled={!selected}
              href={selected && stepFunctionsPaths.editAlias(stateMachineName, selected.name)}
              onFollow={followLink}
            >
              Edit
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setDialog({ kind: 'delete', aliasName: selected.name })}
            >
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && setDialog({ kind: 'start', aliasName: selected.name })}
            >
              Start execution
            </Button>
            {createButton('primary')}
          </SpaceBetween>
        )}
      />
      {dialog?.kind === 'delete' && (
        <DeleteResourceModal
          resourceType="alias"
          name={dialog.aliasName}
          deletion={deletion}
          variables={dialog.aliasName}
          onDismiss={closeDialog}
        />
      )}
      {dialog?.kind === 'start' && (
        <StartExecutionModal
          target={{
            ...target,
            qualifier: { value: dialog.aliasName, label: `alias ${dialog.aliasName}` },
          }}
          onDismiss={closeDialog}
        />
      )}
    </SpaceBetween>
  );
}
