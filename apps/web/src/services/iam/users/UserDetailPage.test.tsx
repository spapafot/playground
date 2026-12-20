import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createAccessKey,
  createAttachedPolicy,
  createCustomerPolicy,
  createGroupSummary,
  createUserDetail,
  iamApiUrls,
} from '../iam-test-data';

const USER_NAME = 'developer';
const USER_PATH = `/iam/users/${USER_NAME}`;
const USER_API_PATH = iamApiUrls.user(USER_NAME);
const ACCESS_KEYS_API_PATH = `${USER_API_PATH}/access-keys`;
const ACCESS_KEY_ID = 'EMULATORAKEXAMPLE1';

const readersPolicy = createCustomerPolicy('readers-policy');
const developer = createUserDetail(USER_NAME, {
  groupNames: ['readers'],
  accessKeys: [{ accessKeyId: ACCESS_KEY_ID, status: 'Active', createDate: null }],
});

function mockUserApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [USER_API_PATH]: { body: { user: developer } },
    [`${USER_API_PATH}/policies`]: {
      body: {
        policies: [
          createAttachedPolicy(readersPolicy, { viaGroupName: 'readers' }),
          createAttachedPolicy(createCustomerPolicy('direct-policy')),
        ],
      },
    },
    [iamApiUrls.groups]: {
      body: {
        groups: [
          createGroupSummary('readers', {
            attachedPolicies: [{ policyName: 'readers-policy', policyArn: readersPolicy.arn }],
          }),
        ],
      },
    },
    [ACCESS_KEYS_API_PATH]: {
      body: { accessKeys: [createAccessKey(ACCESS_KEY_ID, { description: 'CI pipeline' })] },
    },
    ...extraRoutes,
  });
}

describe('UserDetailPage', () => {
  describe('when the user exists', () => {
    it('should show the summary with the access key', async () => {
      // Arrange
      mockUserApi();

      // Act
      renderApp(USER_PATH);

      // Assert
      expect(await screen.findByText(developer.arn)).toBeInTheDocument();
      expect(screen.getByText(`${ACCESS_KEY_ID} - Active`)).toBeInTheDocument();
      expect(screen.getByText('Disabled')).toBeInTheDocument();
    });

    it('should open Set permissions boundary for the user from the Permissions tab', async () => {
      // Arrange
      const user = userEvent.setup();
      mockUserApi({ [iamApiUrls.policies]: { body: { policies: [readersPolicy] } } });
      renderApp(USER_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: /Permissions boundary/ }));
      await user.click(screen.getByRole('button', { name: 'Set permissions boundary' }));

      // Assert
      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: `Set permissions boundary for ${USER_NAME}`,
        }),
      ).toBeVisible();
      expect(await screen.findByRole('radio', { name: 'Select readers-policy' })).toBeVisible();
    });

    it('should show how each policy is attached on the Permissions tab', async () => {
      // Arrange
      mockUserApi();

      // Act
      renderApp(USER_PATH);

      // Assert
      const groupRow = (await screen.findByRole('link', { name: 'readers-policy' })).closest('tr');
      expect(
        within(groupRow as HTMLElement).getByRole('link', { name: 'readers' }),
      ).toHaveAttribute('href', '/iam/groups/readers');
      const directRow = screen.getByRole('link', { name: 'direct-policy' }).closest('tr');
      expect(within(directRow as HTMLElement).getByText('Directly')).toBeInTheDocument();
    });

    it('should not let a policy inherited from a group be removed from the user', async () => {
      // Arrange
      const user = userEvent.setup();
      mockUserApi();
      renderApp(USER_PATH);

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Select readers-policy' }));

      // Assert
      expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
    });

    it('should remove the user from the selected group on the Groups tab', async () => {
      // Arrange
      const user = userEvent.setup();
      const leavePath = `${USER_API_PATH}/groups/readers`;
      const fetchMock = mockUserApi({ [`DELETE ${leavePath}`]: { status: 204 } });
      renderApp(`${USER_PATH}?tab=groups`);
      const groupsTable = await screen.findByRole('table', { name: 'User groups membership' });
      expect(
        await within(groupsTable).findByRole('link', { name: 'readers-policy' }),
      ).toBeVisible();

      // Act
      await user.click(within(groupsTable).getByRole('checkbox', { name: 'Select readers' }));
      await user.click(screen.getByRole('button', { name: 'Remove' }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }),
      );

      // Assert
      expect(await screen.findByText('Removed developer from readers.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', leavePath)).toHaveLength(1);
    });

    it('should deactivate an access key after confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const keyPath = `${ACCESS_KEYS_API_PATH}/${ACCESS_KEY_ID}`;
      const fetchMock = mockUserApi({ [`PATCH ${keyPath}`]: { status: 204 } });
      renderApp(`${USER_PATH}?tab=security-credentials`);
      expect(await screen.findByText('CI pipeline')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: `Actions for ${ACCESS_KEY_ID}` }));
      await user.click(await screen.findByRole('menuitem', { name: 'Deactivate' }));
      const dialog = await screen.findByRole('dialog', { name: `Deactivate ${ACCESS_KEY_ID}?` });
      await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

      // Assert
      expect(await screen.findByText(`Access key ${ACCESS_KEY_ID} deactivated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', keyPath)).toEqual([{ status: 'Inactive' }]);
    });

    it('should delete an inactive access key once its ID is typed', async () => {
      // Arrange
      const user = userEvent.setup();
      const keyPath = `${ACCESS_KEYS_API_PATH}/${ACCESS_KEY_ID}`;
      const fetchMock = mockUserApi({
        [ACCESS_KEYS_API_PATH]: {
          body: { accessKeys: [createAccessKey(ACCESS_KEY_ID, { status: 'Inactive' })] },
        },
        [`DELETE ${keyPath}`]: { status: 204 },
      });
      renderApp(`${USER_PATH}?tab=security-credentials`);
      await user.click(await screen.findByRole('button', { name: `Actions for ${ACCESS_KEY_ID}` }));
      await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: `Delete ${ACCESS_KEY_ID}?` });

      // Act
      await user.type(within(dialog).getByPlaceholderText(ACCESS_KEY_ID), ACCESS_KEY_ID);
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Access key ${ACCESS_KEY_ID} deleted.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', keyPath)).toHaveLength(1);
    });

    it('should show the empty access keys state with Create access key', async () => {
      // Arrange
      mockUserApi({ [ACCESS_KEYS_API_PATH]: { body: { accessKeys: [] } } });

      // Act
      renderApp(`${USER_PATH}?tab=security-credentials`);

      // Assert
      expect(await screen.findByText(/No access keys\./)).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Create access key' })).toHaveLength(2);
    });
  });

  describe('when the user does not exist', () => {
    it('should say so with a link back to the users', async () => {
      // Arrange
      mockApi({
        [USER_API_PATH]: {
          status: 404,
          body: errorBody('NoSuchEntityException', 'The user cannot be found.'),
        },
      });

      // Act
      renderApp(USER_PATH);

      // Assert
      expect(await screen.findByText('User not found')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Go to IAM users' })).toHaveAttribute(
        'href',
        '/iam/users',
      );
    });
  });
});

describe('AddUserToGroupsPage', () => {
  it('should offer only the groups the user is not in and add the selected ones', async () => {
    // Arrange
    const user = userEvent.setup();
    const groupsPath = `${USER_API_PATH}/groups`;
    const fetchMock = mockUserApi({
      [iamApiUrls.groups]: {
        body: { groups: [createGroupSummary('readers'), createGroupSummary('admins')] },
      },
      [`POST ${groupsPath}`]: { status: 204 },
    });
    renderApp(`${USER_PATH}/groups`);
    expect(await screen.findByRole('link', { name: 'admins' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'readers' })).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Select admins' }));
    await user.click(screen.getByRole('button', { name: 'Add user to group(s)' }));

    // Assert
    expect(await screen.findByText('Added developer to admins.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', groupsPath)).toEqual([{ groupNames: ['admins'] }]);
  });
});
