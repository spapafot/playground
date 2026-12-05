import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import { createTestGroup, usersGroupsApiUrls } from '../users-groups-test-data';

const GROUPS_PATH = `/cognito/user-pools/${TEST_POOL_ID}/user-management/groups`;
const admins = createTestGroup();
const readers = createTestGroup({ groupName: 'readers', description: null, precedence: null });

function mockGroupsApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [usersGroupsApiUrls.groups()]: { body: { groups: [readers, admins] } },
    ...routes,
  });
}

describe('GroupsPage', () => {
  it('should list the groups by name with "-" for missing values', async () => {
    mockGroupsApi();

    renderApp(GROUPS_PATH);

    const adminsLink = await screen.findByRole('link', { name: 'admins' });
    expect(adminsLink).toHaveAttribute('href', `${GROUPS_PATH}/details/admins`);
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0] as HTMLElement).getByText('admins')).toBeInTheDocument();
    const readersRow = screen.getByRole('link', { name: 'readers' }).closest('tr') as HTMLElement;
    expect(within(readersRow).getAllByText('-')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Refresh/ })).not.toBeInTheDocument();
  });

  it('should filter by name and description', async () => {
    const user = userEvent.setup();
    mockGroupsApi();
    renderApp(GROUPS_PATH);
    await screen.findByRole('link', { name: 'admins' });

    await user.type(
      screen.getByRole('searchbox', { name: 'Filter groups by name and description' }),
      'administ',
    );

    expect(screen.getByRole('link', { name: 'admins' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'readers' })).not.toBeInTheDocument();
  });

  it('should delete the selected group once confirmed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroupsApi({
      [`DELETE ${usersGroupsApiUrls.group('readers')}`]: { status: 204 },
    });
    renderApp(GROUPS_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select readers' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete group?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Group readers deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', usersGroupsApiUrls.group('readers'))).toHaveLength(
      1,
    );
  });

  it('should show the empty state with Create group', async () => {
    mockGroupsApi({ [usersGroupsApiUrls.groups()]: { body: { groups: [] } } });

    renderApp(GROUPS_PATH);

    expect(await screen.findByText('No groups found')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create group' })).toHaveLength(2);
  });
});
