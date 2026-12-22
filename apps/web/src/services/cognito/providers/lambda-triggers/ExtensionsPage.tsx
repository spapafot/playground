import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useUserPool } from '../../cognito-queries';
import { DeleteConfirmationModal } from '../../components/DeleteConfirmationModal';
import { PoolNotFoundState } from '../../components/PoolNotFoundState';
import { lambdaPagePaths, providersPaths } from '../providers-paths';
import { useRemoveLambdaTrigger } from '../providers-queries';
import { EDITABLE_TRIGGERS } from '../providers-types';
import {
  formatTriggerVersion,
  functionNameFromArn,
  isEditableTrigger,
  toTriggerRows,
  type TriggerRow,
} from './lambda-trigger-options';

const DESCRIPTION =
  'Add and configure Lambda triggers for your user pool. Cognito can invoke Lambda functions in ' +
  'your account to customize authentication actions. Lambda triggers allow you to customize how ' +
  'you register and confirm users, authenticate users, send messages, and generate tokens.';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<TriggerRow>[] = [
  { id: 'trigger', header: 'Lambda triggers', cell: (row) => row.label, isRowHeader: true },
  {
    id: 'function',
    header: 'Attached Lambda function',
    cell: (row) => {
      const functionName = functionNameFromArn(row.lambdaArn);
      return <RouterLink href={lambdaPagePaths.function(functionName)}>{functionName}</RouterLink>;
    },
  },
  { id: 'version', header: 'Trigger event version', cell: formatTriggerVersion },
];

export function EmulatorTriggerNote() {
  return (
    <Alert type="info">
      The emulator stores every Lambda trigger, but it may not invoke all of them during sign-up,
      sign-in and messaging.
    </Alert>
  );
}

function DeleteTriggerModal({
  poolId,
  row,
  onDismiss,
  onDeleted,
}: {
  poolId: string;
  row: TriggerRow;
  onDismiss: () => void;
  onDeleted: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const removeTrigger = useRemoveLambdaTrigger(poolId);

  function confirmDelete(): void {
    removeTrigger.mutate(row.trigger, {
      onSuccess: () => {
        notify({ type: 'success', content: `${row.label} Lambda trigger deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, `Failed to delete the ${row.label} Lambda trigger`),
      onSettled: onDismiss,
    });
  }

  return (
    <DeleteConfirmationModal
      title="Delete Lambda trigger?"
      loading={removeTrigger.isPending}
      onConfirm={confirmDelete}
      onDismiss={onDismiss}
    >
      Remove the <b>{row.label}</b> trigger from this user pool? The Lambda function{' '}
      <b>{functionNameFromArn(row.lambdaArn)}</b> is not deleted.
    </DeleteConfirmationModal>
  );
}

/** Capture admin/cognito/11-extensions. */
export function ExtensionsPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const userPool = useUserPool(poolId);
  const [selected, setSelected] = useState<TriggerRow | null>(null);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingRow, setDeletingRow] = useState<TriggerRow | null>(null);
  const addPath = providersPaths.addTrigger(poolId);

  if (isNotFound(userPool.error)) return <PoolNotFoundState poolId={poolId} />;

  const rows = toTriggerRows(userPool.data?.lambdaTriggers ?? []);
  // Keep the selection only while its trigger is still attached
  const selectedRow = rows.find((row) => row.trigger === selected?.trigger) ?? null;
  const attachedCount = rows.filter((row) => isEditableTrigger(row.trigger)).length;
  const canAdd = attachedCount < EDITABLE_TRIGGERS.length;

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Extensions" />}>
          Extensions
        </Header>
      }
    >
      <SpaceBetween size="l">
        <EmulatorTriggerNote />
        {userPool.error && (
          <ResourceErrorAlert
            error={userPool.error}
            resourceLabel="Lambda triggers"
            onRetry={() => void userPool.refetch()}
          />
        )}
        <Table
          items={rows}
          columnDefinitions={COLUMN_DEFINITIONS}
          variant="container"
          selectionType="single"
          trackBy="trigger"
          selectedItems={selectedRow ? [selectedRow] : []}
          onSelectionChange={({ detail }) => setSelected(detail.selectedItems[0] ?? null)}
          loading={userPool.isPending}
          loadingText="Loading Lambda triggers"
          ariaLabels={{
            selectionGroupLabel: 'Items selection',
            itemSelectionLabel: (_selection, row) => `Select ${row.label}`,
            tableLabel: 'Lambda triggers',
          }}
          empty={
            <EmptyState
              title="No Lambda triggers"
              description="No Lambda triggers to display."
              action={<Button onClick={() => navigate(addPath)}>Add Lambda trigger</Button>}
            />
          }
          header={
            <Header
              variant="h2"
              counter={`(${rows.length})`}
              info={<InfoLink topic="Lambda triggers" />}
              description={DESCRIPTION}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    disabled={!selectedRow || !isEditableTrigger(selectedRow.trigger)}
                    onClick={() => {
                      if (selectedRow) {
                        navigate(providersPaths.editTrigger(poolId, selectedRow.trigger));
                      }
                    }}
                  >
                    Edit
                  </Button>
                  <Button disabled={!selectedRow} onClick={() => setDeletingRow(selectedRow)}>
                    Delete
                  </Button>
                  <Button variant="primary" disabled={!canAdd} onClick={() => navigate(addPath)}>
                    Add Lambda trigger
                  </Button>
                </SpaceBetween>
              }
            >
              Lambda triggers
            </Header>
          }
        />
      </SpaceBetween>
      {deletingRow && (
        <DeleteTriggerModal
          poolId={poolId}
          row={deletingRow}
          onDismiss={() => setDeletingRow(null)}
          onDeleted={() => setSelected(null)}
        />
      )}
    </ContentLayout>
  );
}
