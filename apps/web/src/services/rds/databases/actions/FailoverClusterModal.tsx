import Box from '@cloudscape-design/components/box';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import type { DbCluster } from '../../rds-types';
import { useFailoverCluster } from '../databases-queries';
import { ConfirmActionModal } from './ConfirmActionModal';

interface FailoverClusterModalProps {
  cluster: DbCluster;
  onDismiss: () => void;
}

/** Built without a capture. RDS picks the reader that becomes the writer. */
export function FailoverClusterModal({ cluster, onDismiss }: FailoverClusterModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const failover = useFailoverCluster();

  function confirm(): void {
    failover.mutate(cluster.id, {
      onSuccess: () => notify({ type: 'success', content: `Failing over ${cluster.id}.` }),
      onError: (error) => reportError(error, `Failed to fail over ${cluster.id}`),
      onSettled: onDismiss,
    });
  }

  return (
    <ConfirmActionModal
      title="Failover DB cluster?"
      confirmLabel="Failover"
      loading={failover.isPending}
      onConfirm={confirm}
      onDismiss={onDismiss}
    >
      <Box variant="p">
        Are you sure you want to fail over {cluster.id}? A reader instance becomes the writer.
      </Box>
    </ConfirmActionModal>
  );
}
