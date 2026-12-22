import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { APP_ID, APP_PATH, appRoutes, makeApp, makeBranch } from '../hosting/hosting-test-fixtures';
import { dismissAmplifyToast, resetNavbarState } from '../ui';

const ROLES_PATH = '/api/iam/roles';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-amp-role';

describe('GeneralSettingsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should show the app details with the production branch URL', async () => {
    // Arrange
    mockApi(
      appRoutes({}, [makeBranch({ branchName: 'main', stage: 'PRODUCTION', framework: 'React' })]),
    );

    // Act
    renderApp(`/amplify/apps/${APP_ID}/general`);

    // Assert
    const details = await screen.findByRole('region', { name: 'App details' });
    expect(within(details).getByRole('heading', { level: 2, name: 'my-site' })).toBeVisible();
    expect(within(details).getByText('WEB')).toBeInTheDocument();
    expect(
      await within(details).findByRole('link', {
        name: new RegExp(`http://main\\.${APP_ID}\\.localhost:8787`),
      }),
    ).toBeInTheDocument();
    expect(within(details).getByText('React')).toBeInTheDocument();
    expect(within(details).getByText(makeApp().appArn)).toBeInTheDocument();
  });

  it('should focus the confirmation field when the Delete app dialog opens', async () => {
    // Arrange
    mockApi(appRoutes());
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/general`);
    const card = await screen.findByRole('region', { name: 'Delete app' });

    // Act
    await user.click(within(card).getByRole('button', { name: 'Delete app' }));

    // Assert
    const dialog = await screen.findByRole('dialog', { name: 'Delete this app?' });
    expect(within(dialog).getByRole('textbox')).toHaveFocus();
  });

  it('should keep Delete app disabled until "delete" is typed', async () => {
    // Arrange
    mockApi(appRoutes());
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/general`);
    const card = await screen.findByRole('region', { name: 'Delete app' });

    // Act
    await user.click(within(card).getByRole('button', { name: 'Delete app' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this app?' });
    await user.type(within(dialog).getByRole('textbox'), 'delet');

    // Assert
    expect(within(dialog).getByRole('button', { name: 'Delete app' })).toBeDisabled();
  });

  it('should delete the app, show the console toast and open All apps', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [`DELETE ${APP_PATH}`]: { status: 204 },
      '/api/amplify/apps': { body: { apps: [] } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/general`);
    const card = await screen.findByRole('region', { name: 'Delete app' });

    // Act
    await user.click(within(card).getByRole('button', { name: 'Delete app' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this app?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete app' }));

    // Assert
    expect(
      await screen.findByText(
        'Successfully deleted my-site. Backend resources for all branches successfully queued ' +
          'for deletion.',
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ship fullstack apps fast' }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', APP_PATH)).toHaveLength(1);
    // The page is up until the list has loaded, and must not ask for what is gone
    expect(getRequestBodies(fetchMock, 'GET', APP_PATH)).toHaveLength(1);
  });

  it('should show the error in the dialog when the delete fails', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [`DELETE ${APP_PATH}`]: { status: 500, body: errorBody('INTERNAL', 'Could not delete') },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/general`);
    const card = await screen.findByRole('region', { name: 'Delete app' });

    // Act
    await user.click(within(card).getByRole('button', { name: 'Delete app' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this app?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete app' }));

    // Assert
    expect(await within(dialog).findByText('Could not delete')).toBeInTheDocument();
  });

  it('should show the error state when the app fails to load', async () => {
    // Arrange
    mockApi({ [APP_PATH]: { status: 500, body: {} } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/general`);

    // Assert
    expect(await screen.findByText('Failed to load the app')).toBeInTheDocument();
  });
});

describe('EditGeneralSettingsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should require an app name', async () => {
    // Arrange
    const fetchMock = mockApi(appRoutes());
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/general/edit`);

    // Act
    await user.clear(await screen.findByLabelText('App name'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', APP_PATH)).toEqual([]);
  });

  it('should rename the app and return to General settings', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [`PATCH ${APP_PATH}`]: { body: { app: makeApp({ name: 'renamed-site' }) } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/general/edit`);
    const name = await screen.findByLabelText('App name');

    // Act
    await user.clear(name);
    await user.type(name, ' renamed-site ');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated renamed-site.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', APP_PATH)).toEqual([{ name: 'renamed-site' }]);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'General settings' }),
    ).toBeInTheDocument();
  });

  it('should link to the service role and repository settings', async () => {
    // Arrange
    mockApi(appRoutes());

    // Act
    renderApp(`/amplify/apps/${APP_ID}/general/edit`);

    // Assert
    expect(await screen.findByRole('link', { name: 'Edit Service role' })).toHaveAttribute(
      'href',
      `/amplify/apps/${APP_ID}/general/service-role`,
    );
    expect(screen.getByRole('link', { name: 'Edit repository settings' })).toHaveAttribute(
      'href',
      `/amplify/apps/${APP_ID}/general/repository`,
    );
  });
});

describe('ServiceRolePage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should list the IAM roles and send the chosen role ARN', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [ROLES_PATH]: { body: { roles: [{ roleName: 'lc-amp-role', arn: ROLE_ARN }] } },
      [`PATCH ${APP_PATH}`]: { body: { app: makeApp({ iamServiceRoleArn: ROLE_ARN }) } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/general/service-role`);
    await screen.findByRole('option', { name: 'lc-amp-role' });

    // Act
    await user.selectOptions(screen.getByLabelText('Service role'), 'lc-amp-role');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated my-site.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', APP_PATH)).toEqual([
      { iamServiceRoleArn: ROLE_ARN },
    ]);
  });

  it('should keep a role IAM no longer lists and send null to remove it', async () => {
    // Arrange
    const missingArn = 'arn:aws:iam::000000000000:role/gone-role';
    const fetchMock = mockApi({
      ...appRoutes({ iamServiceRoleArn: missingArn }),
      [ROLES_PATH]: { body: { roles: [] } },
      [`PATCH ${APP_PATH}`]: { body: { app: makeApp() } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/general/service-role`);
    const select = await screen.findByLabelText('Service role');
    await screen.findByRole('option', { name: 'gone-role' });
    expect(select).toHaveValue(missingArn);

    // Act
    await user.selectOptions(select, 'No service role');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('Successfully updated my-site.');
    expect(getRequestBodies(fetchMock, 'PATCH', APP_PATH)).toEqual([{ iamServiceRoleArn: null }]);
  });

  it('should show the error when the roles fail to load', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [ROLES_PATH]: { status: 500, body: {} } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/general/service-role`);

    // Assert
    expect(await screen.findByText('Failed to load IAM roles')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });
});

describe('RepositorySettingsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should explain that a manual app has no repository', async () => {
    // Arrange
    mockApi(appRoutes());

    // Act
    renderApp(`/amplify/apps/${APP_ID}/general/repository`);

    // Assert
    expect(
      await screen.findByText('This app was deployed without Git and has no repository.'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Repository URL')).not.toBeInTheDocument();
  });

  it('should refuse a repository URL that is not https', async () => {
    // Arrange
    const fetchMock = mockApi(appRoutes({ repository: 'https://example.com/team/site.git' }));
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/general/repository`);
    const url = await screen.findByLabelText('Repository URL');

    // Act
    await user.clear(url);
    await user.type(url, 'git@example.com:team/site.git');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(screen.getByText('Enter an https:// repository URL.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', APP_PATH)).toEqual([]);
  });

  it('should send the new repository URL', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes({ repository: 'https://example.com/team/site.git' }),
      [`PATCH ${APP_PATH}`]: { body: { app: makeApp() } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/general/repository`);
    const url = await screen.findByLabelText('Repository URL');

    // Act
    await user.clear(url);
    await user.type(url, 'https://example.com/team/new-site.git');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText('Successfully updated my-site.');
    expect(getRequestBodies(fetchMock, 'PATCH', APP_PATH)).toEqual([
      { repository: 'https://example.com/team/new-site.git' },
    ]);
  });
});
