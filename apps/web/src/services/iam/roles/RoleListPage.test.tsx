import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { createInstanceSummary } from '../../ec2/instances/instances-test-data';
import { createRoleDetail, createRoleSummary, iamApiUrls } from '../iam-test-data';

const ROLES_PATH = '/iam/roles';

const lambdaRole = createRoleSummary('lambda-role');
const accountRole = createRoleSummary('cross-account-role', {
  trustedEntities: ['Account: 000000000000', 'AWS Service: events'],
});

function getRowOf(roleName: string): HTMLElement {
  const row = screen.getByRole('link', { name: roleName }).closest('tr');
  if (!row) throw new Error(`No table row for ${roleName}`);
  return row;
}

describe('RoleListPage', () => {
  describe('when the emulator has roles', () => {
    it('should list each role with its trusted entities and last activity', async () => {
      // Arrange
      mockApi({ [iamApiUrls.roles]: { body: { roles: [lambdaRole, accountRole] } } });

      // Act
      renderApp(ROLES_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'lambda-role' })).toHaveAttribute(
        'href',
        '/iam/roles/lambda-role',
      );
      const accountRow = within(getRowOf('cross-account-role'));
      expect(accountRow.getByText('Account: 000000000000')).toBeInTheDocument();
      expect(accountRow.getByText('AWS Service: events')).toBeInTheDocument();
      expect(within(getRowOf('lambda-role')).getByText('-')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /Roles/ })).toHaveTextContent('(2)');
    });

    it('should enable Delete only while a role is selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [iamApiUrls.roles]: { body: { roles: [lambdaRole] } } });
      renderApp(ROLES_PATH);
      await screen.findByRole('link', { name: 'lambda-role' });
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Select lambda-role' }));

      // Assert
      expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
      expect(screen.getByRole('heading', { level: 1, name: /Roles/ })).toHaveTextContent('(1/1)');
    });
  });

  describe('when deleting a role', () => {
    it('should ask for the role name, delete the role and confirm with a flash', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [iamApiUrls.roles]: () => ({ body: { roles: isDeleted ? [] : [lambdaRole] } }),
        [`DELETE ${iamApiUrls.role('lambda-role')}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(ROLES_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select lambda-role' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog');
      const confirmButton = within(dialog).getByRole('button', { name: 'Delete' });
      expect(confirmButton).toBeDisabled();

      // Act
      await user.type(within(dialog).getByPlaceholderText('lambda-role'), 'lambda-role');
      await user.click(confirmButton);

      // Assert
      expect(await screen.findByText('Role lambda-role deleted.')).toBeInTheDocument();
      const deleteCalls = fetchMock.mock.calls.filter(
        ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
      );
      expect(deleteCalls.map(([input]) => String(input))).toEqual([iamApiUrls.role('lambda-role')]);
    });

    it('should name the instance profile that goes with the role and the instances that use it', async () => {
      // Arrange
      const user = userEvent.setup();
      const profileArn = `arn:aws:iam::000000000000:instance-profile/app/${lambdaRole.roleName}`;
      const roleDetail = createRoleDetail('lambda-role', { instanceProfileArns: [profileArn] });
      mockApi({
        [iamApiUrls.roles]: { body: { roles: [lambdaRole] } },
        [iamApiUrls.role('lambda-role')]: { body: { role: roleDetail } },
        '/api/ec2/instances': {
          body: {
            instances: [
              createInstanceSummary({
                instanceId: 'i-0a',
                name: 'web',
                iamInstanceProfileArn: profileArn,
              }),
              createInstanceSummary({ instanceId: 'i-0b', name: 'other' }),
            ],
          },
        },
      });
      renderApp(ROLES_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select lambda-role' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));

      // Assert
      const dialog = within(await screen.findByRole('dialog'));
      expect(
        await dialog.findByText(/inline policies and the instance profile lambda-role\.$/),
      ).toBeInTheDocument();
      expect(
        await dialog.findByText(/^Instances use the instance profile lambda-role: i-0a \(web\)\./),
      ).toBeInTheDocument();
    });

    it('should say when an instance profile with another name blocks the delete', async () => {
      // Arrange
      const user = userEvent.setup();
      const instanceProfileArns = ['lambda-role', 'shared'].map(
        (name) => `arn:aws:iam::000000000000:instance-profile/${name}`,
      );
      mockApi({
        [iamApiUrls.roles]: { body: { roles: [lambdaRole] } },
        [iamApiUrls.role('lambda-role')]: {
          body: { role: createRoleDetail('lambda-role', { instanceProfileArns }) },
        },
        '/api/ec2/instances': { body: { instances: [] } },
      });
      renderApp(ROLES_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select lambda-role' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));

      // Assert
      const dialog = within(await screen.findByRole('dialog'));
      expect(
        await dialog.findByText(/cannot be deleted, because it is in an instance profile with/),
      ).toHaveTextContent('another name: shared.');
      expect(dialog.queryByText(/and the instance profile/)).not.toBeInTheDocument();
    });

    it('should confirm several roles with "delete" and report the ones that failed', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [iamApiUrls.roles]: { body: { roles: [lambdaRole, accountRole] } },
        [`DELETE ${iamApiUrls.role('lambda-role')}`]: { status: 204 },
        [`DELETE ${iamApiUrls.role('cross-account-role')}`]: {
          status: 409,
          body: errorBody('DeleteConflictException', 'Cannot delete entity.'),
        },
      });
      renderApp(ROLES_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select all roles' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete 2 roles?' });

      // Act
      await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Role lambda-role deleted.')).toBeInTheDocument();
      expect(screen.getByText('Failed to delete role cross-account-role')).toBeInTheDocument();
    });
  });

  describe('when the emulator has no roles', () => {
    it('should show the empty state with a Create role button', async () => {
      // Arrange
      mockApi({ [iamApiUrls.roles]: { body: { roles: [] } } });

      // Act
      renderApp(ROLES_PATH);

      // Assert
      expect(await screen.findByText('No roles to display')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Create role' })).toHaveLength(2);
    });
  });

  describe('when the roles cannot be loaded', () => {
    it('should show the error with a Retry button', async () => {
      // Arrange
      mockApi({
        [iamApiUrls.roles]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Down.') },
      });

      // Act
      renderApp(ROLES_PATH);

      // Assert
      expect(await screen.findByText('Failed to load roles')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
  });
});
