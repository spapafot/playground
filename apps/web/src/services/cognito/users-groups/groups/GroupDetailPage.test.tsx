import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import {
  createTestGroup,
  createTestUser,
  TEST_ROLE_ARN,
  TEST_SUB,
  usersGroupsApiUrls,
} from '../users-groups-test-data';

const GROUPS_PATH = `/cognito/user-pools/${TEST_POOL_ID}/user-management/groups`;
const DETAIL_PATH = `${GROUPS_PATH}/details/admins`;
const EDIT_PATH = `${DETAIL_PATH}/edit`;
const OTHER_SUB = '22d15bc3-f349-46cb-9abf-3034d90bb3c8';
const ana = createTestUser();
const bob = createTestUser({ userName: OTHER_SUB, email: 'bob@example.com' });

function mockGroupApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [usersGroupsApiUrls.group('admins')]: {
      body: { group: createTestGroup({ roleArn: TEST_ROLE_ARN }) },
    },
    [usersGroupsApiUrls.groupMembers('admins')]: { body: { users: [ana] } },
    [usersGroupsApiUrls.users()]: { body: { users: [ana, bob] } },
    [usersGroupsApiUrls.groups()]: { body: { groups: [] } },
    [usersGroupsApiUrls.iamRoles]: {
      body: { roles: [{ roleName: 'lc-cog-users-role', arn: TEST_ROLE_ARN }] },
    },
    ...routes,
  });
}

describe('GroupDetailPage', () => {
  it('should show the group information and its members', async () => {
    mockGroupApi();

    renderApp(DETAIL_PATH);

    expect(await screen.findByText('Administrators')).toBeInTheDocument();
    expect(screen.getByText(TEST_ROLE_ARN)).toBeInTheDocument();
    const members = screen.getByRole('table', { name: 'Group members' });
    expect(await within(members).findByRole('link', { name: TEST_SUB })).toHaveAttribute(
      'href',
      `/cognito/user-pools/${TEST_POOL_ID}/user-management/users/details/${TEST_SUB}`,
    );
  });

  it('should add a user who is not a member yet', async () => {
    // Arrange
    const user = userEvent.setup();
    const memberUrl = usersGroupsApiUrls.member('admins', OTHER_SUB);
    const fetchMock = mockGroupApi({ [`PUT ${memberUrl}`]: { status: 204 } });
    renderApp(DETAIL_PATH);
    await screen.findByRole('link', { name: TEST_SUB });

    // Act
    await user.click(screen.getByRole('button', { name: 'Add user to group' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add user to group' });
    await user.click(within(dialog).getByRole('button', { name: /User/ }));
    expect(
      within(dialog).queryByRole('option', { name: /ana@example.com/ }),
    ).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('option', { name: /bob@example.com/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    // Assert
    expect(await screen.findByText('User bob@example.com added to group admins.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', memberUrl)).toHaveLength(1);
  });

  it('should show in the dialog why a user could not be added', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroupApi({
      [`PUT ${usersGroupsApiUrls.member('admins', OTHER_SUB)}`]: {
        status: 404,
        body: errorBody('UserNotFoundException', 'User does not exist.'),
      },
    });
    renderApp(DETAIL_PATH);
    await user.click(await screen.findByRole('button', { name: 'Add user to group' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add user to group' });
    await user.click(await within(dialog).findByRole('button', { name: /User/ }));
    await user.click(await screen.findByRole('option', { name: /bob@example.com/ }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    // Assert
    await expectErrorInDialog('Add user to group', {
      header: 'Failed to add the user to the group',
      message: 'User does not exist.',
    });
  });

  it('should remove the selected member once confirmed', async () => {
    // Arrange
    const user = userEvent.setup();
    const memberUrl = usersGroupsApiUrls.member('admins', TEST_SUB);
    let isDeleted = false;
    const fetchMock = mockGroupApi({
      [usersGroupsApiUrls.group('admins')]: lateRoute({ body: { group: createTestGroup() } }),
      [usersGroupsApiUrls.groupMembers('admins')]: () => ({
        body: { users: isDeleted ? [] : [ana] },
      }),
      [`DELETE ${memberUrl}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(DETAIL_PATH);
    await user.click(await screen.findByRole('radio', { name: `Select ${TEST_SUB}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove user from group' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remove user from group?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }));

    // Assert
    expect(
      await screen.findByText('User ana@example.com removed from group admins.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', memberUrl)).toHaveLength(1);
  });

  it('should delete the group and return to the groups list', async () => {
    const user = userEvent.setup();
    mockGroupApi({ [`DELETE ${usersGroupsApiUrls.group('admins')}`]: { status: 204 } });
    renderApp(DETAIL_PATH);
    await screen.findByText('Administrators');

    await user.click(screen.getByRole('button', { name: 'Delete group' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete group?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Group admins deleted.')).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: /Groups/ })).toBeInTheDocument();
  });

  it('should show a not found state for a group that does not exist', async () => {
    mockGroupApi({
      [usersGroupsApiUrls.group('admins')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Group not found.'),
      },
    });

    renderApp(DETAIL_PATH);

    expect(await screen.findByText('Group not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Groups' })).toHaveAttribute('href', GROUPS_PATH);
  });
});

describe('EditGroupPage', () => {
  it('should save the changed description and precedence without the role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroupApi({
      [`PUT ${usersGroupsApiUrls.group('admins')}`]: {
        body: { group: createTestGroup({ description: 'Admins', precedence: 5 }) },
      },
    });
    renderApp(EDIT_PATH);
    const description = await screen.findByLabelText('Description');
    await user.clear(description);
    await user.type(description, 'Admins');
    const precedence = screen.getByLabelText('Precedence');
    await user.clear(precedence);
    await user.type(precedence, '5');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Group admins updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', usersGroupsApiUrls.group('admins'))).toEqual([
      { description: 'Admins', precedence: 5 },
    ]);
  });

  it('should send nothing when the user changed nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroupApi();
    renderApp(EDIT_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('table', { name: 'Group members' });
    expect(getRequestBodies(fetchMock, 'PUT', usersGroupsApiUrls.group('admins'))).toEqual([]);
  });

  it('should show a refused save above the buttons', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'Role ARN format is not valid.';
    mockGroupApi({
      [`PUT ${usersGroupsApiUrls.group('admins')}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', message),
      },
    });
    renderApp(EDIT_PATH);
    await user.type(await screen.findByLabelText(/^Description/), ' 2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('should not empty a precedence the emulator cannot remove', async () => {
    const user = userEvent.setup();
    const fetchMock = mockGroupApi();
    renderApp(EDIT_PATH);
    await user.clear(await screen.findByLabelText('Precedence'));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      screen.getByText("Enter a precedence. The emulator can't remove a group's precedence."),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', usersGroupsApiUrls.group('admins'))).toHaveLength(0);
  });

  it('should not offer "No IAM role" for a group that has a role', async () => {
    const user = userEvent.setup();
    mockGroupApi();
    renderApp(EDIT_PATH);
    await screen.findByLabelText('Precedence');

    await user.click(screen.getByRole('button', { name: /IAM role/ }));

    expect(await screen.findByRole('option', { name: /lc-cog-users-role/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'No IAM role' })).not.toBeInTheDocument();
  });
});
