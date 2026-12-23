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
  const remove = useReservedInstancesChange((items: readonly ReservedInstances[]) =>
    runEach(items, (item) => reservedInstancesApi.deleteQueued(item.reservedInstancesId)),
  );
  const count = reservedInstances.length;

  return (
    <ActionModal
      header="Delete queued Reserved Instances"
      confirmLabel="Delete"
      loading={remove.isPending}
      error={remove.data?.failures[0]?.error}
      onDismiss={onDismiss}
      onConfirm={() =>
        remove.mutate(reservedInstances, {
          onSuccess: ({ failures }) => {
            if (failures.length > 0) return;
            notify({
              type: 'success',
              content: `Successfully deleted ${count} queued ${count === 1 ? 'purchase' : 'purchases'}`,
            });
            onDismiss();
          },
        })
      }
    >
      Delete {count === 1 ? 'the queued purchase' : `${count} queued purchases`}? The emulator keeps
      deleted purchases in the list with the state Queued-deleted.
    </ActionModal>
  );
}
