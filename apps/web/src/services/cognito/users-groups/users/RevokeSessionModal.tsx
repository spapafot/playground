import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { useNotifications } from '../../../../shell/notifications';
import { useRevokeUserSession } from '../users-groups-queries';
import type { UserSession } from '../users-groups-types';

const CONSEQUENCES: Record<UserSession['type'], string> = {
  TOKEN:
    'Its refresh token stops working, and the user has to sign in to the app again. While the user has an SSO session, managed login does that without asking.',
  SSO: 'The user has to sign in again the next time an app opens managed login. Apps that the user is signed in to keep their own sessions.',
};

interface RevokeSessionModalProps {
  poolId: string;
  userName: string;
  session: UserSession;
  onDismiss: () => void;
  onRevoked: () => void;
}

/** Built without a capture. Mount it only while it is open. */
export function RevokeSessionModal({
  poolId,
  userName,
  session,
  onDismiss,
  onRevoked,
}: RevokeSessionModalProps) {
  const { notify } = useNotifications();
  const revokeSession = useRevokeUserSession(poolId, userName);

  function confirm(): void {
    revokeSession.mutate(session.sessionId, {
      onSuccess: () => {
        notify({ type: 'success', content: `Session ${session.sessionId} revoked.` });
        onRevoked();
      },
    });
  }

  return (
    <FormModal
      header="Revoke session?"
      saveLabel="Revoke"
      saving={revokeSession.isPending}
      error={dialogFailure(revokeSession.error, 'Failed to revoke session')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      Revoke <b>{session.sessionId}</b>? {CONSEQUENCES[session.type]}
    </FormModal>
  );
}
