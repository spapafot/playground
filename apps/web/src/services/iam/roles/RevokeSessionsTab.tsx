import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { useNotifications } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import { useRevokeRoleSessions } from '../iam-queries';

/** The inline policy the console adds; listed on the Permissions tab afterwards. */
const REVOKE_POLICY_NAME = 'AWSRevokeOlderSessions';

/** The role's "Revoke sessions" tab (built without a capture). */
export function RevokeSessionsTab({
  roleName,
  lockedReason,
}: {
  roleName: string;
  /** Why the role can't be changed (protected-entities.ts), if it can't. */
  lockedReason?: string;
}) {
  const { notify } = useNotifications();
  const revokeSessions = useRevokeRoleSessions(roleName);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAcknowledged, setIsAcknowledged] = useState(false);

  function openModal(): void {
    // Without the error and the acknowledgement of an earlier try
    revokeSessions.reset();
    setIsAcknowledged(false);
    setIsModalOpen(true);
  }

  const closeModal = () => setIsModalOpen(false);

  function revoke(): void {
    revokeSessions.mutate(undefined, {
      onSuccess: () => {
        notify({ type: 'success', content: `Active sessions of ${roleName} revoked.` });
        closeModal();
      },
    });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button
              disabled={lockedReason !== undefined}
              disabledReason={lockedReason}
              onClick={openModal}
            >
              Revoke active sessions
            </Button>
          }
        >
          Revoke active sessions
        </Header>
      }
    >
      <SpaceBetween size="s">
        <Box>
          If the temporary credentials of this role may have been exposed, revoke them. IAM then
          denies every action to sessions that were issued before now. Sessions issued later, and
          new sessions, keep their permissions.
        </Box>
        <Box>
          Playground adds the inline policy <b>{REVOKE_POLICY_NAME}</b> to the role, as the console
          does. Revoking again moves its cut-off time to the new moment.
        </Box>
      </SpaceBetween>
      {isModalOpen && (
        <ConfirmModal
          title="Revoke active sessions?"
          confirmLabel="Revoke active sessions"
          loading={revokeSessions.isPending}
          disabled={!isAcknowledged}
          error={dialogFailure(revokeSessions.error, 'Failed to revoke active sessions')}
          onConfirm={revoke}
          onDismiss={closeModal}
        >
          <SpaceBetween size="m">
            <Box>
              Every session of {roleName} issued before now loses its permissions. Applications that
              use them must assume the role again.
            </Box>
            <Checkbox
              checked={isAcknowledged}
              onChange={({ detail }) => setIsAcknowledged(detail.checked)}
            >
              I acknowledge that I am revoking all active sessions for this role.
            </Checkbox>
          </SpaceBetween>
        </ConfirmModal>
      )}
    </Container>
  );
}
