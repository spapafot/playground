import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import { createTestGroup, TEST_ROLE_ARN, usersGroupsApiUrls } from '../users-groups-test-data';

const CREATE_PATH = `/cognito/user-pools/${TEST_POOL_ID}/user-management/groups/create`;

function mockCreateGroupApi(routes: Parameters<typeof mockApi>[0] = {}) {
  const created = createTestGroup({ roleArn: TEST_ROLE_ARN, precedence: 2 });
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [usersGroupsApiUrls.iamRoles]: {
      body: { roles: [{ roleName: 'lc-cog-users-role', arn: TEST_ROLE_ARN }] },
    },
    [`POST ${usersGroupsApiUrls.groups()}`]: { status: 201, body: { group: created } },
    [usersGroupsApiUrls.group('admins')]: { body: { group: created } },
    [usersGroupsApiUrls.groupMembers('admins')]: { body: { users: [] } },
    [usersGroupsApiUrls.users()]: { body: { users: [] } },
    ...routes,
  });
}

describe('CreateGroupPage', () => {
  it('should create the group with its role and precedence and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateGroupApi();
    renderApp(CREATE_PATH);
    await user.type(await screen.findByLabelText('Group name'), 'admins');
    await user.type(screen.getByLabelText('Description'), 'Administrators');
    await user.click(screen.getByRole('button', { name: /IAM role/ }));
    await user.click(await screen.findByRole('option', { name: /lc-cog-users-role/ }));
    await user.type(screen.getByLabelText('Precedence'), '2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create group' }));

    // Assert
    expect(await screen.findByText('Group admins created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.groups())).toEqual([
      { groupName: 'admins', description: 'Administrators', roleArn: TEST_ROLE_ARN, precedence: 2 },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'admins' })).toBeInTheDocument();
  });

  it('should send only the name when the optional fields are empty', async () => {
    const user = userEvent.setup();
    const fetchMock = mockCreateGroupApi();
    renderApp(CREATE_PATH);
    await user.type(await screen.findByLabelText('Group name'), 'admins');

    await user.click(screen.getByRole('button', { name: 'Create group' }));

    await screen.findByText('Group admins created.');
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.groups())).toEqual([
      { groupName: 'admins' },
    ]);
  });

  it('should refuse a name with a space and a negative precedence', async () => {
    const user = userEvent.setup();
    const fetchMock = mockCreateGroupApi();
    renderApp(CREATE_PATH);
    await user.type(await screen.findByLabelText('Group name'), 'my group');
    await user.type(screen.getByLabelText('Precedence'), '-1');

    await user.click(screen.getByRole('button', { name: 'Create group' }));

    expect(
      screen.getByText(
        'Group names can contain letters, numbers, symbols and punctuation, but no spaces.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Enter a whole number, 0 or higher.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', usersGroupsApiUrls.groups())).toHaveLength(0);
  });

  it('should show a taken name under the name field', async () => {
    const user = userEvent.setup();
    mockCreateGroupApi({
      [`POST ${usersGroupsApiUrls.groups()}`]: {
        status: 409,
        body: errorBody('GroupExistsException', 'A group with the name already exists.'),
      },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByLabelText('Group name'), 'admins');

    await user.click(screen.getByRole('button', { name: 'Create group' }));

    expect(await screen.findByText('A group with the name already exists.')).toBeVisible();
  });
});
