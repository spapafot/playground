import Modal from '@cloudscape-design/components/modal';
import type { ReactNode } from 'react';

import { freshData } from '../../../../api/fresh-data';
import { LoadingState } from '../../../../components/LoadingState';
import { OpenedForm } from '../../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import type { IdentityPoolDetail } from '../identity-pool-types';
import { useIdentityPool } from '../identity-pools-queries';

interface OpenedPoolDialogProps {
  id: string;
  /** The header of the dialog that opens once the pool is read again. */
  header: string;
  onDismiss: () => void;
  children: (pool: IdentityPoolDetail) => ReactNode;
}

/** A dialog starts from the pool as it is now, and keeps that state until it closes. */
export function OpenedPoolDialog({ id, header, onDismiss, children }: OpenedPoolDialogProps) {
  const query = useIdentityPool(id);
  const pool = freshData(query);
  if (pool) return <OpenedForm openedWith={pool}>{children}</OpenedForm>;
  return (
    <Modal visible header={header} closeAriaLabel="Close dialog" onDismiss={onDismiss}>
      {query.error ? (
        <ResourceErrorAlert
          error={query.error}
          resourceLabel="identity pool"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <LoadingState text="Loading identity pool" />
      )}
    </Modal>
  );
}
