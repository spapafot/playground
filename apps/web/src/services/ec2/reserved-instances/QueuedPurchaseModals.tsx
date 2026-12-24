import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications } from '../../../shell/notifications';
import { formatListDate, formatValue } from '../ec2-format';
import { ActionModal } from '../network-interfaces/ActionModal';
import { runEach } from '../security-groups/run-each';
import { reservedInstancesApi } from './reserved-instances-api';
import { useReservedInstancesChange } from './reserved-instances-queries';
import type { ReservedInstances } from './reserved-instances-types';

/** Queues the same purchase for the moment the current one expires. */
export function RenewReservedInstancesModal({
  reservedInstances,
  onDismiss,
}: {
  reservedInstances: ReservedInstances;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const renew = useReservedInstancesChange(reservedInstancesApi.renew);

  return (
    <ActionModal
      header="Renew Reserved Instances"
      confirmLabel="Order all"
      loading={renew.isPending}
      error={renew.error}
      onDismiss={onDismiss}
      onConfirm={() =>
        renew.mutate(reservedInstances.reservedInstancesId, {
          onSuccess: () => {
            notify({
              type: 'success',
              content: 'Successfully queued the renewal of your Reserved Instances',
            });
            onDismiss();
          },
        })
      }
    >
      Queue a purchase of {reservedInstances.instanceCount}{' '}
      {formatValue(reservedInstances.instanceType)} with the same configuration for{' '}
      {formatListDate(reservedInstances.end)}, when the current term ends? You can delete the queued
      purchase before then.
    </ActionModal>
  );
}

export function DeleteQueuedModal({
  reservedInstances,
  onDismiss,
}: {
  reservedInstances: readonly ReservedInstances[];
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const remove = useReservedInstancesChange((items: readonly ReservedInstances[]) =>
    runEach(items, (item) => reservedInstancesApi.deleteQueued(item.reservedInstancesId)),
  );
  const remaining = reservedInstances.filter(
    (item) => !deletedIds.includes(item.reservedInstancesId),
  );
  const failures = remove.data?.failures ?? [];

  function confirm() {
    remove.mutate(remaining, {
      onSuccess: ({ succeeded, failures: refused }) => {
        if (refused.length > 0) {
          setDeletedIds((ids) => [...ids, ...succeeded.map((item) => item.reservedInstancesId)]);
          return;
        }
        const count = reservedInstances.length;
        notify({
          type: 'success',
          content: `Successfully deleted ${count} queued ${count === 1 ? 'purchase' : 'purchases'}`,
        });
        onDismiss();
      },
    });
  }

  return (
    <ActionModal
      header="Delete queued Reserved Instances"
      confirmLabel="Delete"
      loading={remove.isPending}
      onDismiss={onDismiss}
      onConfirm={confirm}
    >
      <SpaceBetween size="m">
        {failures.map(({ item, error }) => (
          <Alert key={item.reservedInstancesId} type="error">
            {item.reservedInstancesId} was not deleted: {error.message}
          </Alert>
        ))}
        {deletedIds.length > 0 && <Alert type="success">Deleted: {deletedIds.join(', ')}</Alert>}
        <div>
          Delete{' '}
          {remaining.length === 1
            ? `the queued purchase ${remaining[0]?.reservedInstancesId}`
            : `${remaining.length} queued purchases`}
          ? The emulator keeps deleted purchases in the list with the state Queued-deleted.
        </div>
      </SpaceBetween>
    </ActionModal>
  );
}
