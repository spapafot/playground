import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import { createUserSummary, iamApiUrls } from '../iam-test-data';

const USERS_PATH = '/iam/users';
const PROTECTED_ENTITIES_URL = '/api/iam/protected-entities';
const NOTHING_PROTECTED = { protectedEntities: { userName: '-', groupNames: [], policyArns: [] } };

const developer = createUserSummary('developer', {
  groupNames: ['admins', 'readers'],
  accessKeys: [
    { accessKeyId: 'EMULATORKEY1', status: 'Active', createDate: new Date().toISOString() },
    { accessKeyId: 'EMULATORKEY2', status: 'Inactive', createDate: new Date().toISOString() },
  ],
});
const emulatorUser = createUserSummary('emulator');

function getRowOf(userName: string): HTMLElement {
  const row = screen.getByRole('link', { name: userName }).closest('tr');
  if (!row) throw new Error(`No table row for ${userName}`);
  return row;
}

describe('UserListPage', () => {
  describe('when the emulator has users', () => {
    it('should show each user with its groups count and access keys', async () => {
      // Arrange
      mockApi({ [iamApiUrls.users]: { body: { users: [developer, emulatorUser] } } });

      // Act
      renderApp(USERS_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'developer' })).toHaveAttribute(
        'href',
        '/iam/users/developer',
      );
      const developerRow = within(getRowOf('developer'));
      expect(developerRow.getByText('2')).toBeInTheDocument();
      expect(developerRow.getByText('Active - EMULATORKEY1')).toBeInTheDocument();
      expect(developerRow.getByText('Inactive - EMULATORKEY2')).toBeInTheDocument();
      expect(developerRow.getByText('0 days')).toBeInTheDocument();
      expect(within(getRowOf('emulator')).getByText('0')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /IAM users/ })).toHaveTextContent('(2)');
    });
  });

  describe('when deleting users', () => {
    it('should show console access, MFA and signing certificates per user', async () => {
      // Arrange
      const signedInUser = createUserSummary('console-user', {
        consoleAccess: true,
        mfaDeviceTypes: ['Virtual'],
        signingCertificateStatuses: ['Active', 'Inactive'],
      });
      mockApi({ [iamApiUrls.users]: { body: { users: [signedInUser, emulatorUser] } } });

      // Act
      renderApp(USERS_PATH);

      // Assert
      await screen.findByRole('link', { name: 'console-user' });
      const row = within(getRowOf('console-user'));
      expect(row.getByText('Enabled')).toBeInTheDocument();
      expect(row.getByText('Virtual (1)')).toBeInTheDocument();
      expect(row.getByText('Active (1), Inactive (1)')).toBeInTheDocument();
      expect(within(getRowOf('emulator')).getByText('Disabled')).toBeInTheDocument();
    });

    it('should require the word "confirm" before deleting the selected user', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      mockApi({
        [iamApiUrls.users]: () => ({ body: { users: isDeleted ? [] : [developer] } }),
        // The list drops the row while this check is still on its way
        [PROTECTED_ENTITIES_URL]: lateRoute({ body: NOTHING_PROTECTED }),
        [`DELETE ${iamApiUrls.user('developer')}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(USERS_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select developer' }));
      await user.click(screen.getByRole('button', { name: 'Delete user' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete developer?' });
      const confirmButton = within(dialog).getByRole('button', { name: 'Delete user' });
      expect(confirmButton).toBeDisabled();

      // Act
      await user.type(within(dialog).getByPlaceholderText('confirm'), 'confirm');
      await user.click(confirmButton);

      // Assert
      expect(await screen.findByText('User developer deleted.')).toBeInTheDocument();
    });

    it('should speak of several users in the plural', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [iamApiUrls.users]: { body: { users: [developer, createUserSummary('tester')] } },
      });
      renderApp(USERS_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select developer' }));
      await user.click(screen.getByRole('checkbox', { name: 'Select tester' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete user' }));

      // Assert
      const dialog = await screen.findByRole('dialog', { name: 'Delete 2 users?' });
      expect(within(dialog).getByText(/also delete all their user data/)).toBeVisible();
    });

    it('should report the protected emulator user as an error', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [iamApiUrls.users]: { body: { users: [emulatorUser] } },
        [`DELETE ${iamApiUrls.user('emulator')}`]: {
          status: 409,
          body: errorBody(
            'ProtectedCredentialsException',
            'Playground uses the access key EMULATORKEY to reach the emulator.',
          ),
        },
      });
      renderApp(USERS_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select emulator' }));
      await user.click(screen.getByRole('button', { name: 'Delete user' }));
      const dialog = await screen.findByRole('dialog');

      // Act
      await user.type(within(dialog).getByPlaceholderText('confirm'), 'confirm');
      await user.click(within(dialog).getByRole('button', { name: 'Delete user' }));

      // Assert
      expect(await screen.findByText('Failed to delete user emulator')).toBeInTheDocument();
      expect(
        screen.getByText('Playground uses the access key EMULATORKEY to reach the emulator.'),
      ).toBeInTheDocument();
    });
  });

  describe('when there are no users', () => {
    it('should show the empty state', async () => {
      // Arrange
      mockApi({ [iamApiUrls.users]: { body: { users: [] } } });

      // Act
      renderApp(USERS_PATH);

      // Assert
      expect(await screen.findByText('No users to display.')).toBeInTheDocument();
    });
  });
});
