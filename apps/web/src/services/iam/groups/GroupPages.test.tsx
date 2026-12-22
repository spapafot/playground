import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import {
  createAttachedPolicy,
  createAwsPolicy,
  createGroupSummary,
  createUserSummary,
  iamApiUrls,
} from '../iam-test-data';

const GROUPS_PATH = '/iam/groups';
const PROTECTED_ENTITIES_URL = '/api/iam/protected-entities';
const NOTHING_PROTECTED = { protectedEntities: { userName: '-', groupNames: [], policyArns: [] } };
const readOnlyAccess = createAwsPolicy('ReadOnlyAccess');
const readers = createGroupSummary('readers', {
  userNames: ['developer'],
  attachedPolicies: [{ policyName: 'ReadOnlyAccess', policyArn: readOnlyAccess.arn }],
});
const empty = createGroupSummary('empty-group');
const developer = createUserSummary('developer', { groupNames: ['readers'] });
const tester = createUserSummary('tester');

function getRowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No table row for ${name}`);
  return row;
}

describe('GroupListPage', () => {
  it('should show the member count and whether permissions are defined', async () => {
    // Arrange
    mockApi({ [iamApiUrls.groups]: { body: { groups: [readers, empty] } } });

    // Act
    renderApp(GROUPS_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'readers' })).toHaveAttribute(
      'href',
      '/iam/groups/readers',
    );
    expect(within(getRowOf('readers')).getByText('Defined')).toBeInTheDocument();
    expect(within(getRowOf('readers')).getByText('1')).toBeInTheDocument();
    expect(within(getRowOf('empty-group')).getByText('Not defined')).toBeInTheDocument();
  });

  it('should delete the selected group once its name is typed', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [iamApiUrls.groups]: () => ({ body: { groups: isDeleted ? [] : [empty] } }),
      // The list drops the row while this check is still on its way
      [PROTECTED_ENTITIES_URL]: lateRoute({ body: NOTHING_PROTECTED }),
      [`DELETE ${iamApiUrls.group('empty-group')}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(GROUPS_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select empty-group' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete empty-group?' });

    // Act
    await user.type(within(dialog).getByPlaceholderText('empty-group'), 'empty-group');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('User group empty-group deleted.')).toBeInTheDocument();
  });
});

describe('CreateGroupPage', () => {
  function mockCreateApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
    return mockApi({
      [iamApiUrls.users]: { body: { users: [developer, tester] } },
      [iamApiUrls.policies]: { body: { policies: [readOnlyAccess] } },
      [iamApiUrls.group('auditors')]: { body: { group: createGroupSummary('auditors') } },
      [iamApiUrls.groups]: { body: { groups: [] } },
      ...extraRoutes,
    });
  }

  it('should create the group with the selected users and policies', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi({
      [`POST ${iamApiUrls.groups}`]: {
        status: 201,
        body: { group: createGroupSummary('auditors') },
      },
    });
    renderApp('/iam/groups/create');
    await user.type(await screen.findByLabelText('User group name'), 'auditors');
    await user.click(await screen.findByRole('checkbox', { name: 'Select tester' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select ReadOnlyAccess' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user group' }));

    // Assert
    expect(await screen.findByText('User group auditors created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.groups)).toEqual([
      { groupName: 'auditors', userNames: ['tester'], policyArns: [readOnlyAccess.arn] },
    ]);
  });

  it('should show a taken name under the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateApi({
      [`POST ${iamApiUrls.groups}`]: {
        status: 409,
        body: errorBody('EntityAlreadyExistsException', 'Group with name auditors already exists.'),
      },
    });
    renderApp('/iam/groups/create');
    await user.type(await screen.findByLabelText('User group name'), 'auditors');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user group' }));

    // Assert
    expect(await screen.findByText('Group with name auditors already exists.')).toBeVisible();
  });

  it('should not send a name with characters IAM refuses', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateApi();
    renderApp('/iam/groups/create');
    await user.type(await screen.findByLabelText('User group name'), 'my group');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create user group' }));

    // Assert
    expect(screen.getByText("Use alphanumeric and '+=,.@-_' characters.")).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', iamApiUrls.groups)).toHaveLength(0);
  });
});

describe('GroupDetailPage', () => {
  function mockGroupApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
    return mockApi({
      [iamApiUrls.group('readers')]: { body: { group: readers } },
      [iamApiUrls.users]: { body: { users: [developer, tester] } },
      [`${iamApiUrls.group('readers')}/policies`]: {
        body: { policies: [createAttachedPolicy(readOnlyAccess)] },
      },
      ...extraRoutes,
    });
  }

  it('should list the members with their group count', async () => {
    // Arrange
    mockGroupApi();

    // Act
    renderApp('/iam/groups/readers');

    // Assert
    expect(await screen.findByRole('tab', { name: 'Users (1)' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'developer' })).toBeInTheDocument();
    expect(screen.getByText('None')).toBeInTheDocument();
    expect(screen.getByText(readers.arn)).toBeInTheDocument();
  });

  it('should remove the selected member from the group', async () => {
    // Arrange
    const user = userEvent.setup();
    const leavePath = `${iamApiUrls.user('developer')}/groups/readers`;
    const fetchMock = mockGroupApi({ [`DELETE ${leavePath}`]: { status: 204 } });
    renderApp('/iam/groups/readers');
    await user.click(await screen.findByRole('checkbox', { name: 'Select developer' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }),
    );

    // Assert
    expect(await screen.findByText('Removed developer from readers.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', leavePath)).toHaveLength(1);
  });

  it('should list the attached policies on the Permissions tab', async () => {
    // Arrange
    mockGroupApi();

    // Act
    renderApp('/iam/groups/readers?tab=permissions');

    // Assert
    expect(await screen.findByRole('link', { name: 'ReadOnlyAccess' })).toBeInTheDocument();
    expect(screen.getByText('You can attach up to 10 managed policies.')).toBeInTheDocument();
  });

  it('should say when the group does not exist', async () => {
    // Arrange
    mockApi({
      [iamApiUrls.group('readers')]: {
        status: 404,
        body: errorBody('NoSuchEntityException', 'The group cannot be found.'),
      },
    });

    // Act
    renderApp('/iam/groups/readers');

    // Assert
    expect(await screen.findByText('User group not found')).toBeInTheDocument();
  });
});

describe('AddGroupUsersPage', () => {
  it('should offer users outside the group and add the selected ones', async () => {
    // Arrange
    const user = userEvent.setup();
    const usersPath = `${iamApiUrls.group('readers')}/users`;
    const fetchMock = mockApi({
      [iamApiUrls.group('readers')]: { body: { group: readers } },
      [iamApiUrls.users]: { body: { users: [developer, tester] } },
      [`POST ${usersPath}`]: { status: 204 },
    });
    renderApp('/iam/groups/readers/users');
    expect(await screen.findByRole('link', { name: 'tester' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'developer' })).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Select tester' }));
    await user.click(screen.getByRole('button', { name: 'Add users' }));

    // Assert
    expect(await screen.findByText('Added tester to readers.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', usersPath)).toEqual([{ userNames: ['tester'] }]);
  });
});

describe('Edit user group', () => {
  it('should rename the group and open it under its new name', async () => {
    // Arrange
    const user = userEvent.setup();
    const groupPath = iamApiUrls.group('auditors');
    const fetchMock = mockApi({
      [groupPath]: { body: { group: createGroupSummary('auditors') } },
      [iamApiUrls.group('reviewers')]: { body: { group: createGroupSummary('reviewers') } },
      [`PATCH ${groupPath}`]: { status: 204 },
    });
    renderApp('/iam/groups/auditors');
    await user.click(
      await screen.findByRole('button', { name: 'Edit group summary for auditors' }),
    );
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit user group' }));
    await user.clear(dialog.getByRole('textbox', { name: 'User group name' }));
    await user.type(dialog.getByRole('textbox', { name: 'User group name' }), 'reviewers');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('User group reviewers updated.')).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: /reviewers/ })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', groupPath)).toEqual([
      { newGroupName: 'reviewers' },
    ]);
  });

  it('should show a taken name on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    const groupPath = iamApiUrls.group('auditors');
    mockApi({
      [groupPath]: { body: { group: createGroupSummary('auditors') } },
      [`PATCH ${groupPath}`]: {
        status: 409,
        body: errorBody('EntityAlreadyExists', 'Group with name readers already exists.'),
      },
    });
    renderApp('/iam/groups/auditors');
    await user.click(
      await screen.findByRole('button', { name: 'Edit group summary for auditors' }),
    );
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit user group' }));
    await user.clear(dialog.getByRole('textbox', { name: 'User group name' }));
    await user.type(dialog.getByRole('textbox', { name: 'User group name' }), 'readers');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await dialog.findByText('Group with name readers already exists.')).toBeVisible();
  });
});
