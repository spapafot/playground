import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { StatusCell } from '../tools/components/StatusCell';
import { isSettling } from '../tools/tools-format';
import { toolsPaths } from '../tools/tools-paths';
import { AssociateGatewayModal } from './AssociateGatewayModal';
import { DisassociateGatewayModal } from './DisassociateGatewayModal';
import { formatPolicyEngineMode, NO_CHANGE_WHILE_SETTLING } from './policy-format';
import { useAssociatedGateways } from './policy-queries';
import type { AssociatedGateway, PolicyEngine } from './policy-types';

const COLUMNS: TableProps.ColumnDefinition<AssociatedGateway>[] = [
  {
    id: 'name',
    header: 'Gateway name',
    cell: ({ id, name }) => <RouterLink href={toolsPaths.gateway(id)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'mode',
    header: 'Enforcement mode',
    cell: ({ mode }) => formatPolicyEngineMode(mode),
    sortingField: 'mode',
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => <StatusCell status={status} />,
    sortingField: 'status',
  },
];

type OpenDialog =
  { type: 'associate' } | { type: 'edit' | 'disassociate'; gateway: AssociatedGateway };

/** Built without a capture: the gateways that name the policy engine. */
export function AssociatedGatewaysTable({ engine }: { engine: PolicyEngine }) {
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  return (
    <>
      <ResourceTable
        title="Associated gateways"
        variant="container"
        query={useAssociatedGateways(engine.id)}
        columnDefinitions={COLUMNS}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name }) => [id, name]}
        emptyTitle="No associated gateways"
        emptyDescription="No gateway uses this policy engine."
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
                onClick={() => selected && setDialog({ type: 'edit', gateway: selected })}
              >
                Edit enforcement mode
              </Button>
              <Button
                {...state}
                onClick={() => selected && setDialog({ type: 'disassociate', gateway: selected })}
              >
                Disassociate
              </Button>
              <Button onClick={() => setDialog({ type: 'associate' })}>Associate Gateway</Button>
            </SpaceBetween>
          );
        }}
      />
      {dialog?.type === 'associate' && <AssociateGatewayModal engine={engine} onDismiss={close} />}
      {dialog?.type === 'edit' && (
        <AssociateGatewayModal engine={engine} gateway={dialog.gateway} onDismiss={close} />
      )}
      {dialog?.type === 'disassociate' && (
        <DisassociateGatewayModal engine={engine} gateway={dialog.gateway} onDismiss={close} />
      )}
    </>
  );
}
