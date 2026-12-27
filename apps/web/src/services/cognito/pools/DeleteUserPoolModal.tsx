import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { isChangedSinceOpened } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TypedConfirmationModal } from '../../../components/TypedConfirmationModal';
import { useNotifications } from '../../../shell/notifications';
import { useUserPool } from '../cognito-queries';
import type { UserPoolDetail } from '../cognito-types';
import { useDeleteUserPool } from './pools-queries';

interface DeleteUserPoolModalProps {
  pool: { id: string; name: string };
  onDismiss: () => void;
  onDeleted: () => void;
}

interface PoolDomain {
  name: string;
  kind: 'Cognito domain' | 'custom domain';
}

function domainsOf(pool: UserPoolDetail): PoolDomain[] {
  return [
    ...(pool.domain ? [{ name: pool.domain, kind: 'Cognito domain' as const }] : []),
    ...(pool.customDomain ? [{ name: pool.customDomain, kind: 'custom domain' as const }] : []),
  ];
}

/**
 * Cognito refuses to delete a pool with a domain, so the user agrees to delete the domain first,
 * as in the console. A pool with deletion protection is refused too; the dialog stays open and
 * shows why. Mount it only while it is open.
 */
export function DeleteUserPoolModal({ pool, onDismiss, onDeleted }: DeleteUserPoolModalProps) {
  const { notify } = useNotifications();
  const poolQuery = useUserPool(pool.id);
  const detail = freshData(poolQuery);
  const [confirmedDomains, setConfirmedDomains] = useState<readonly string[]>([]);
  const deletePool = useDeleteUserPool(() => {
    notify({ type: 'success', content: `User pool ${pool.name} deleted.` });
    onDeleted();
  });
  const domains = detail ? domainsOf(detail) : [];
  const domainNames = domains.map(({ name }) => name);

  function confirmDelete(): void {
    deletePool.mutate(
      { poolId: pool.id, domains: domainNames },
      {
        onError: (error) => {
          // The dialog then asks for the domain that was added in the meantime
          if (isChangedSinceOpened(error)) void poolQuery.refetch();
        },
      },
    );
  }

  function toggleDomain(name: string, isConfirmed: boolean): void {
    setConfirmedDomains((previous) =>
      isConfirmed ? [...previous, name] : previous.filter((domain) => domain !== name),
    );
  }

  function dismiss(): void {
    deletePool.reset();
    onDismiss();
  }

  return (
    <TypedConfirmationModal
      visible
      title={`Delete user pool ${pool.name}?`}
      confirmationText={pool.name}
      fieldLabel="To confirm deletion, enter the user pool name in the text input field."
      confirmLabel="Delete"
      confirmDisabled={!detail || domainNames.some((name) => !confirmedDomains.includes(name))}
      loading={deletePool.isPending}
      onConfirm={confirmDelete}
      onDismiss={dismiss}
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Delete <b>{pool.name}</b> ({pool.id}) permanently? Its users, groups and app clients are
          deleted with it. This action cannot be undone.
        </Box>
        <Alert type="warning">
          If you delete this user pool, and your app still relies on it, any sign-in and sign-up
          attempts will fail.
        </Alert>
        {!detail && !poolQuery.error && <LoadingState text="Loading user pool" />}
        {!detail && poolQuery.error && (
          <ResourceErrorAlert
            error={poolQuery.error}
            resourceLabel="user pool"
            onRetry={() => void poolQuery.refetch()}
          />
        )}
        {domains.length > 0 && (
          <SpaceBetween size="xs">
            <Box variant="p">
              To delete this user pool, permit Amazon Cognito to also take the following
              prerequisite actions.
            </Box>
            {domains.map(({ name, kind }) => (
              <Checkbox
                key={name}
                checked={confirmedDomains.includes(name)}
                onChange={({ detail: change }) => toggleDomain(name, change.checked)}
              >
                Delete {kind} {name}
              </Checkbox>
            ))}
          </SpaceBetween>
        )}
        {deletePool.error && (
          <Alert type="error" header="Failed to delete user pool">
            {isChangedSinceOpened(deletePool.error)
              ? 'The user pool has another domain now. Nothing was deleted. Check the prerequisite actions, then delete again.'
              : deletePool.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </TypedConfirmationModal>
  );
}
