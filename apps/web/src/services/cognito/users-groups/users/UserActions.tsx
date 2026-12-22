import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import type { UserPoolDetail } from '../../cognito-types';
import { ConfirmActionModal } from '../components/ConfirmActionModal';
import { userDisplayName } from '../user-format';
import { usersGroupsPaths } from '../users-groups-paths';
import { useUserAction } from '../users-groups-queries';
import type { CognitoUser, UserAction, UserStatus } from '../users-groups-types';
import { DeleteUserModal } from './DeleteUserModal';
import { SetPasswordModal } from './SetPasswordModal';

type ConfirmedAction = Extract<UserAction, 'reset-password' | 'disable' | 'global-sign-out'>;
type MenuItemId = UserAction | 'set-password';

interface ActionMessages {
  /** Flash content after it worked. */
  success: (userLabel: string) => string;
  failure: string;
}

const ACTION_MESSAGES: Record<UserAction, ActionMessages> = {
  'reset-password': {
    success: (userLabel) => `Password reset for user ${userLabel}.`,
    failure: 'Failed to reset the password',
  },
  disable: {
    success: (userLabel) => `User access disabled for ${userLabel}.`,
    failure: 'Failed to disable user access',
  },
  enable: {
    success: (userLabel) => `User access enabled for ${userLabel}.`,
    failure: 'Failed to enable user access',
  },
  confirm: {
    success: (userLabel) => `Account of user ${userLabel} confirmed.`,
    failure: 'Failed to confirm the account',
  },
  'global-sign-out': {
    success: (userLabel) => `User ${userLabel} signed out of all sessions.`,
    failure: 'Failed to sign the user out',
  },
};

/** The actions that ask first (built without a capture). */
const CONFIRMATIONS: Record<
  ConfirmedAction,
  { header: string; confirmLabel: string; body: (userLabel: string) => string }
> = {
  'reset-password': {
    header: 'Reset password?',
    confirmLabel: 'Reset password',
    body: (userLabel) =>
      `Reset the password of ${userLabel}? The user must set a new password with a code that ` +
      'Cognito sends to their verified email address or phone number.',
  },
  disable: {
    header: 'Disable user access?',
    confirmLabel: 'Disable',
    body: (userLabel) =>
      `Disable access for ${userLabel}? The user can't sign in, and their tokens are revoked, ` +
      'until you enable access again.',
  },
  'global-sign-out': {
    header: 'Sign out of all sessions?',
    confirmLabel: 'Sign out',
    body: (userLabel) =>
      `Sign ${userLabel} out of all sessions? Cognito revokes the user's refresh tokens, so ` +
      'every app asks the user to sign in again.',
  },
};

function isConfirmedAction(action: UserAction): action is ConfirmedAction {
  return action in CONFIRMATIONS;
}

const RESETTABLE_STATUSES: ReadonlySet<UserStatus> = new Set(['CONFIRMED', 'RESET_REQUIRED']);

/**
 * Why AdminResetUserPassword would refuse the user, or undefined when it works: the emulator
 * (like AWS) resets only enabled, confirmed users with a verified email address or phone number.
 */
export function resetPasswordUnavailableReason(user: CognitoUser): string | undefined {
  if (!user.enabled) return 'Enable user access first.';
  if (!RESETTABLE_STATUSES.has(user.userStatus)) {
    return 'Only a confirmed user can have the password reset.';
  }
  if (!user.emailVerified && !user.phoneNumberVerified) {
    return 'The user needs a verified email address or phone number.';
  }
  return undefined;
}

function menuItems(user: CognitoUser): ButtonDropdownProps.Item[] {
  const resetReason = resetPasswordUnavailableReason(user);
  return [
    {
      id: 'reset-password',
      text: 'Reset password',
      disabled: resetReason !== undefined,
      disabledReason: resetReason,
    },
    { id: 'set-password', text: 'Set password' },
    user.enabled
      ? { id: 'disable', text: 'Disable user access' }
      : { id: 'enable', text: 'Enable user access' },
    ...(user.userStatus === 'UNCONFIRMED'
      ? [{ id: 'confirm', text: 'Confirm account' } satisfies ButtonDropdownProps.Item]
      : []),
    { id: 'global-sign-out', text: 'Sign out of all sessions' },
  ];
}

interface UserActionsProps {
  pool: UserPoolDetail;
  user: CognitoUser;
}

/** The user page's header actions: "Delete user" and the "Actions" menu. */
export function UserActions({ pool, user }: UserActionsProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const runAction = useUserAction(pool.id, user.userName);
  const [pendingConfirmation, setPendingConfirmation] = useState<ConfirmedAction | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const userLabel = userDisplayName(user);

  function run(action: UserAction): void {
    const messages = ACTION_MESSAGES[action];
    runAction.mutate(action, {
      onSuccess: () => notify({ type: 'success', content: messages.success(userLabel) }),
      onError: (error) => reportError(error, messages.failure),
      onSettled: () => setPendingConfirmation(null),
    });
  }

  function choose(itemId: string): void {
    const id = itemId as MenuItemId;
    if (id === 'set-password') {
      setIsPasswordModalOpen(true);
      return;
    }
    if (isConfirmedAction(id)) {
      setPendingConfirmation(id);
      return;
    }
    run(id);
  }

  const confirmation = pendingConfirmation && {
    action: pendingConfirmation,
    ...CONFIRMATIONS[pendingConfirmation],
  };

  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <Button onClick={() => setIsDeleteModalOpen(true)}>Delete user</Button>
        <ButtonDropdown
          items={menuItems(user)}
          loading={runAction.isPending && !pendingConfirmation}
          onItemClick={({ detail }) => choose(detail.id)}
        >
          Actions
        </ButtonDropdown>
      </SpaceBetween>
      {confirmation && (
        <ConfirmActionModal
          header={confirmation.header}
          confirmLabel={confirmation.confirmLabel}
          loading={runAction.isPending}
          onConfirm={() => run(confirmation.action)}
          onDismiss={() => setPendingConfirmation(null)}
        >
          {confirmation.body(userLabel)}
        </ConfirmActionModal>
      )}
      {isPasswordModalOpen && (
        <SetPasswordModal
          poolId={pool.id}
          userName={user.userName}
          userLabel={userLabel}
          policy={pool.passwordPolicy}
          onDismiss={() => setIsPasswordModalOpen(false)}
        />
      )}
      {isDeleteModalOpen && (
        <DeleteUserModal
          poolId={pool.id}
          user={user}
          onDismiss={() => setIsDeleteModalOpen(false)}
          onDeleted={() => navigate(usersGroupsPaths.users(pool.id))}
        />
      )}
    </>
  );
}
