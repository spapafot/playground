import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { APP_ID, appPath, appRoutes, makeApp, makeBranch } from '../hosting/hosting-test-fixtures';
import { dismissAmplifyToast, resetNavbarState } from '../ui';

const DEV_PATH = appPath('/branches/dev');

async function selectBranch(
  user: ReturnType<typeof userEvent.setup>,
  branchName: string,
): Promise<void> {
  const table = await screen.findByRole('table', { name: 'Branches' });
  const row = await within(table).findByRole('row', { name: new RegExp(branchName) });
  await user.click(within(row).getByRole('radio'));
}

describe('BranchSettingsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should list the branches with their URL prefix and skew protection', async () => {
    // Arrange
    mockApi(
      appRoutes({}, [
        makeBranch({ branchName: 'main', displayName: 'www', enableSkewProtection: true }),
        makeBranch({ branchName: 'dev' }),
      ]),
    );

    // Act
    renderApp(`/amplify/apps/${APP_ID}/repository`);

    // Assert
    const table = await screen.findByRole('table', { name: 'Branches' });
    const main = await within(table).findByRole('row', { name: /main/ });
    expect(within(main).getByText('www')).toBeInTheDocument();
    expect(within(main).getByText('Enabled')).toBeInTheDocument();
    const dev = within(table).getByRole('row', { name: /dev/ });
    expect(within(dev).getByText('Disabled')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Actions' })).toBeDisabled();
  });

  it('should give the Branch and URL Prefix columns the console widths', async () => {
    // Arrange
    mockApi(appRoutes());

    // Act
    renderApp(`/amplify/apps/${APP_ID}/repository`);

    // Assert
    const table = await screen.findByRole('table', { name: 'Branches' });
    expect(within(table).getByRole('columnheader', { name: /^Branch/ })).toHaveStyle({
      width: '287px',
    });
    expect(within(table).getByRole('columnheader', { name: /^URL Prefix/ })).toHaveStyle({
      width: '304px',
    });
  });

  it('should show the error state when the branches fail to load', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [appPath('/branches')]: { status: 500, body: {} } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/repository`);

    // Assert
    expect(await screen.findByText('Failed to load branches')).toBeInTheDocument();
  });

  it('should send only the changed settings from Edit', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [`PATCH ${DEV_PATH}`]: { body: { branch: makeBranch({ branchName: 'dev' }) } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/repository`);
    await selectBranch(user, 'dev');

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit branch' });
    await user.click(within(dialog).getByRole('switch'));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated dev.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', DEV_PATH)).toEqual([
      { enableSkewProtection: true },
    ]);
  });

  it('should refuse a URL prefix another branch uses', async () => {
    // Arrange
    const fetchMock = mockApi(appRoutes());
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/repository`);
    await selectBranch(user, 'dev');
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit branch' });

    // Act
    const prefix = within(dialog).getByLabelText('URL Prefix');
    await user.clear(prefix);
    await user.type(prefix, 'main');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      within(dialog).getByText('The URL prefix main is taken by the branch main.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', DEV_PATH)).toEqual([]);
  });

  it('should show the API error inside the Edit dialog', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [`PATCH ${DEV_PATH}`]: { status: 409, body: errorBody('CONFLICT', 'Prefix in use') },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/repository`);
    await selectBranch(user, 'dev');
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit branch' });

    // Act
    const prefix = within(dialog).getByLabelText('URL Prefix');
    await user.clear(prefix);
    await user.type(prefix, 'preview');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await within(dialog).findByText('Prefix in use')).toBeInTheDocument();
  });

  it('should delete the selected branch after typing "delete"', async () => {
    // Arrange
    let isDeleted = false;
    const fetchMock = mockApi({
      ...appRoutes(),
      [appPath('')]: lateRoute({ body: { app: makeApp() } }),
      [appPath('/branches')]: () => ({
        body: { branches: isDeleted ? [] : [makeBranch({ branchName: 'dev' })] },
      }),
      [`DELETE ${DEV_PATH}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/repository`);
    await selectBranch(user, 'dev');

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this branch?' });
    const confirm = within(dialog).getByRole('button', { name: 'Delete branch' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(confirm);

    // Assert
    expect(await screen.findByText('Successfully deleted dev.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', DEV_PATH)).toHaveLength(1);
  });

  it('should open Add branch', async () => {
    // Arrange
    mockApi(appRoutes());
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/repository`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add branch' }));

    // Assert
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});
