import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { dismissAmplifyToast, resetNavbarState } from '../ui';
import { APP_ID, appPath, appRoutes } from './hosting-test-fixtures';
import type { AccessControl } from './hosting-types';

const ACCESS_PATH = appPath('/access');

const PUBLIC_ACCESS: AccessControl = {
  allBranches: false,
  appHasCredentials: false,
  branches: [
    { branchName: 'dev', restricted: false, hasCredentials: false },
    { branchName: 'main', restricted: true, hasCredentials: true },
  ],
};

describe('AccessControlPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should list the access setting of every branch with masked credentials', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [ACCESS_PATH]: { body: { accessControl: PUBLIC_ACCESS } } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/access`);

    // Assert
    const table = await screen.findByRole('table', { name: 'Access control' });
    const devRow = await within(table).findByRole('row', { name: /dev/ });
    expect(within(devRow).getByText('Publicly viewable')).toBeInTheDocument();
    const mainRow = within(table).getByRole('row', { name: /main/ });
    expect(within(mainRow).getByText('Restricted - password required')).toBeInTheDocument();
    expect(within(mainRow).getByText('********')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage access' })).toBeInTheDocument();
  });

  it('should show the error with a retry when access control fails to load', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [ACCESS_PATH]: { status: 500, body: errorBody('INTERNAL', 'Boom') },
    });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/access`);

    // Assert
    expect(await screen.findByText('Failed to load access control')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

describe('EditAccessControlPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should require a username and password for a newly restricted branch', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [ACCESS_PATH]: { body: { accessControl: PUBLIC_ACCESS } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/access/edit`);
    const devRow = await screen.findByRole('group', { name: 'dev' });

    // Act
    await user.selectOptions(
      within(devRow).getByLabelText('Access settings'),
      'Restricted - password required',
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(within(devRow).getAllByText('Required')).toHaveLength(2);
    expect(getRequestBodies(fetchMock, 'PUT', ACCESS_PATH)).toEqual([]);
  });

  it('should reject a username with a colon', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [ACCESS_PATH]: { body: { accessControl: PUBLIC_ACCESS } } });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/access/edit`);
    const devRow = await screen.findByRole('group', { name: 'dev' });

    // Act
    await user.selectOptions(
      within(devRow).getByLabelText('Access settings'),
      'Restricted - password required',
    );
    await user.type(within(devRow).getByLabelText('Username'), 'a:b');
    await user.type(within(devRow).getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(within(devRow).getByText('The username cannot contain ":".')).toBeInTheDocument();
  });

  it('should send only the changed branch, then show the toast', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [ACCESS_PATH]: { body: { accessControl: PUBLIC_ACCESS } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/access/edit`);
    const devRow = await screen.findByRole('group', { name: 'dev' });

    // Act
    await user.selectOptions(
      within(devRow).getByLabelText('Access settings'),
      'Restricted - password required',
    );
    await user.type(within(devRow).getByLabelText('Username'), 'admin');
    await user.type(within(devRow).getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated access control.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ACCESS_PATH)).toEqual([
      {
        allBranches: false,
        branches: [
          { branchName: 'dev', restricted: true, username: 'admin', password: 'secret123' },
        ],
        loaded: PUBLIC_ACCESS,
      },
    ]);
    expect(await screen.findByRole('table', { name: 'Access control' })).toBeInTheDocument();
  });

  it('should send one setting for all branches when that box is checked', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [ACCESS_PATH]: { body: { accessControl: PUBLIC_ACCESS } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/access/edit`);
    await user.click(await screen.findByLabelText('Manage access for all branches'));
    const allRow = screen.getByRole('group', { name: 'All branches' });

    // Act
    await user.selectOptions(
      within(allRow).getByLabelText('Access settings'),
      'Restricted - password required',
    );
    await user.type(within(allRow).getByLabelText('Username'), 'team');
    await user.type(within(allRow).getByLabelText('Password'), 'password1');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('Successfully updated access control.');
    expect(getRequestBodies(fetchMock, 'PUT', ACCESS_PATH)).toEqual([
      {
        allBranches: true,
        setting: { restricted: true, username: 'team', password: 'password1' },
        loaded: PUBLIC_ACCESS,
      },
    ]);
  });

  it('should show the API error when saving fails', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [ACCESS_PATH]: { body: { accessControl: PUBLIC_ACCESS } },
      [`PUT ${ACCESS_PATH}`]: { status: 400, body: errorBody('VALIDATION', 'Bad password') },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/access/edit`);
    const mainRow = await screen.findByRole('group', { name: 'main' });
    await user.selectOptions(
      within(mainRow).getByLabelText('Access settings'),
      'Publicly viewable',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Failed to update access control')).toBeInTheDocument();
    expect(screen.getByText('Bad password')).toBeInTheDocument();
  });

  it('should keep the typed row and name what it replaces after a change elsewhere', async () => {
    // Arrange: the app-wide password was turned on, and dev got a password of its own
    const elsewhere: AccessControl = {
      allBranches: true,
      appHasCredentials: true,
      branches: [
        { branchName: 'dev', restricted: true, hasCredentials: true },
        { branchName: 'main', restricted: false, hasCredentials: false },
      ],
    };
    const fetchMock = mockApi({
      ...appRoutes(),
      ...changedElsewhere({
        read: `GET ${ACCESS_PATH}`,
        save: `PUT ${ACCESS_PATH}`,
        before: { accessControl: PUBLIC_ACCESS },
        after: { accessControl: elsewhere },
        saved: { body: { accessControl: PUBLIC_ACCESS } },
      }),
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/access/edit`);
    const devRow = await screen.findByRole('group', { name: 'dev' });
    await user.selectOptions(
      within(devRow).getByLabelText('Access settings'),
      'Restricted - password required',
    );
    await user.type(within(devRow).getByLabelText('Username'), 'admin');
    await user.type(within(devRow).getByLabelText('Password'), 'secret123');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const warning = await screen.findByText(/Saving again replaces these/);
    const typedPassword = screen.getAllByLabelText('Password')[0];
    const mainSetting = within(screen.getByRole('group', { name: 'main' }));

    // Assert
    expect(warning).toHaveTextContent('All branches: Restricted - password required');
    expect(warning).toHaveTextContent('dev: Restricted - password required');
    expect(typedPassword).toHaveValue('secret123');
    expect(mainSetting.getByLabelText('Access settings')).toHaveValue('Publicly viewable');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Successfully updated access control.')).toBeInTheDocument();
    const branches = [
      { branchName: 'dev', restricted: true, username: 'admin', password: 'secret123' },
    ];
    expect(getRequestBodies(fetchMock, 'PUT', ACCESS_PATH)).toEqual([
      { allBranches: false, branches, loaded: PUBLIC_ACCESS },
      { allBranches: false, branches, loaded: elsewhere },
    ]);
  });

  it('should name only the branches that changed elsewhere before one password replaces all', async () => {
    // Arrange: dev got a password of its own, main had one before
    const elsewhere: AccessControl = {
      ...PUBLIC_ACCESS,
      branches: PUBLIC_ACCESS.branches.map((branch) =>
        branch.branchName === 'dev'
          ? { ...branch, restricted: true, hasCredentials: true }
          : branch,
      ),
    };
    mockApi({
      ...appRoutes(),
      ...changedElsewhere({
        read: `GET ${ACCESS_PATH}`,
        save: `PUT ${ACCESS_PATH}`,
        before: { accessControl: PUBLIC_ACCESS },
        after: { accessControl: elsewhere },
        saved: { body: { accessControl: elsewhere } },
      }),
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/access/edit`);
    await user.click(
      await screen.findByRole('checkbox', { name: 'Manage access for all branches' }),
    );
    const appRow = within(screen.getByRole('group', { name: 'All branches' }));
    await user.selectOptions(
      appRow.getByLabelText('Access settings'),
      'Restricted - password required',
    );
    await user.type(appRow.getByLabelText('Username'), 'admin');
    await user.type(appRow.getByLabelText('Password'), 'secret123');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    const warning = await screen.findByText(/Saving again replaces these/);
    expect(warning).toHaveTextContent('dev: Restricted - password required');
    expect(warning).not.toHaveTextContent('main:');
  });

  it('should name an edited branch that was deleted elsewhere', async () => {
    // Arrange
    const withoutDev: AccessControl = {
      ...PUBLIC_ACCESS,
      branches: PUBLIC_ACCESS.branches.filter((branch) => branch.branchName !== 'dev'),
    };
    mockApi({
      ...appRoutes(),
      ...changedElsewhere({
        read: `GET ${ACCESS_PATH}`,
        save: `PUT ${ACCESS_PATH}`,
        before: { accessControl: PUBLIC_ACCESS },
        after: { accessControl: withoutDev },
        saved: { body: { accessControl: withoutDev } },
      }),
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/access/edit`);
    const devRow = await screen.findByRole('group', { name: 'dev' });
    await user.selectOptions(
      within(devRow).getByLabelText('Access settings'),
      'Restricted - password required',
    );
    await user.type(within(devRow).getByLabelText('Username'), 'admin');
    await user.type(within(devRow).getByLabelText('Password'), 'secret123');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(/These branches were deleted, .* is gone: dev\./),
    ).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'dev' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Saving again replaces/)).not.toBeInTheDocument();
  });
});
