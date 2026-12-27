import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import {
  applicationsApiUrls,
  createAppClientDetail,
  createAppClientSummary,
  createResourceServer,
  TEST_CLIENT_ID,
} from '../applications-test-data';

const POOL_PAGE = `/cognito/user-pools/${TEST_POOL_ID}`;
const LIST_PAGE = `${POOL_PAGE}/applications/app-clients`;
const CREATE_PAGE = `${LIST_PAGE}/create`;
const DETAIL_PAGE = `${LIST_PAGE}/${TEST_CLIENT_ID}`;
const webClient = createAppClientDetail();

type Routes = Parameters<typeof mockApi>[0];

function mockPool(routes: Routes = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    ...routes,
  });
}

describe('AppClientListPage', () => {
  it('should list the app clients with a link to each one', async () => {
    // Arrange
    mockPool({
      [applicationsApiUrls.appClients]: { body: { appClients: [createAppClientSummary()] } },
    });

    // Act
    renderApp(LIST_PAGE);

    // Assert
    expect(await screen.findByRole('link', { name: 'lc-cog-apps-web' })).toHaveAttribute(
      'href',
      DETAIL_PAGE,
    );
    expect(screen.getByText(TEST_CLIENT_ID)).toBeInTheDocument();
    expect(screen.getByText('(1)')).toBeInTheDocument();
  });

  it('should show the empty state without app clients', async () => {
    // Arrange
    mockPool({ [applicationsApiUrls.appClients]: { body: { appClients: [] } } });

    // Act
    renderApp(LIST_PAGE);

    // Assert
    expect(await screen.findByText('No app clients')).toBeInTheDocument();
  });

  it('should say when the user pool does not exist', async () => {
    // Arrange
    mockPool({
      [applicationsApiUrls.appClients]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'User pool does not exist.'),
      },
    });

    // Act
    renderApp(LIST_PAGE);

    // Assert
    expect(await screen.findByText('User pool not found')).toBeInTheDocument();
  });

  it('should delete the selected client once its name is typed', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockPool({
      [applicationsApiUrls.appClients]: () => ({
        body: { appClients: isDeleted ? [] : [createAppClientSummary()] },
      }),
      [`DELETE ${applicationsApiUrls.appClient()}`]: async () => {
        isDeleted = true;
        await waitFor(() =>
          expect(screen.queryByRole('radio', { name: 'Select lc-cog-apps-web' })).toBeNull(),
        );
        return { status: 204 };
      },
    });
    renderApp(LIST_PAGE);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-cog-apps-web' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete app client lc-cog-apps-web?',
    });

    // Act
    await user.type(within(dialog).getByPlaceholderText('lc-cog-apps-web'), 'lc-cog-apps-web');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    // The list is read again before the delete has answered, as polling can do
    await user.click(screen.getByRole('button', { name: 'Refresh app clients' }));

    // Assert
    expect(await screen.findByText('App client lc-cog-apps-web deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', applicationsApiUrls.appClient())).toHaveLength(1);
  });
});

describe('CreateAppClientPage', () => {
  function mockCreate(routes: Routes = {}) {
    return mockPool({
      [applicationsApiUrls.resourceServers]: {
        body: { resourceServers: [createResourceServer()] },
      },
      [applicationsApiUrls.appClient()]: { body: { appClient: webClient } },
      [`POST ${applicationsApiUrls.appClients}`]: { status: 201, body: { appClient: webClient } },
      ...routes,
    });
  }

  it('should create a traditional web client with a secret and the code flow', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreate();
    renderApp(CREATE_PAGE);
    await user.type(await screen.findByLabelText('App client name'), 'lc-cog-apps-web');
    await user.type(screen.getByLabelText('Return URL'), 'https://example.com/callback');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create app client' }));

    // Assert
    expect(await screen.findByText('App client lc-cog-apps-web created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.appClients)).toEqual([
      {
        clientName: 'lc-cog-apps-web',
        generateSecret: true,
        explicitAuthFlows: ['ALLOW_USER_AUTH', 'ALLOW_USER_SRP_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
        tokenValidity: {
          refreshToken: { value: 30, unit: 'days' },
          accessToken: { value: 60, unit: 'minutes' },
          idToken: { value: 60, unit: 'minutes' },
        },
        authSessionValidityMinutes: 3,
        enableTokenRevocation: true,
        preventUserExistenceErrors: true,
        callbackUrls: ['https://example.com/callback'],
        supportedIdentityProviders: ['COGNITO'],
        allowedOAuthFlows: ['code'],
        allowedOAuthScopes: ['openid', 'email', 'phone'],
      },
    ]);
  });

  it('should create a single-page app client without a secret or OAuth flows', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreate();
    renderApp(CREATE_PAGE);
    await user.click(await screen.findByRole('radio', { name: /Single-page application/ }));
    await user.type(screen.getByLabelText('App client name'), 'lc-cog-apps-spa');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create app client' }));

    // Assert
    await screen.findByText('App client lc-cog-apps-web created.');
    const [body] = getRequestBodies(fetchMock, 'POST', applicationsApiUrls.appClients);
    expect(body).toMatchObject({ clientName: 'lc-cog-apps-spa', generateSecret: false });
    expect(body).not.toHaveProperty('allowedOAuthFlows');
  });

  it('should create a machine-to-machine client with the chosen custom scope', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreate();
    renderApp(CREATE_PAGE);
    await user.click(await screen.findByRole('radio', { name: /Machine-to-machine/ }));
    await user.type(screen.getByLabelText('App client name'), 'lc-cog-apps-m2m');
    await user.click(await screen.findByRole('button', { name: /Select custom scopes/ }));
    await user.click(await screen.findByText('https://api.example.com/read'));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create app client' }));

    // Assert
    await screen.findByText('App client lc-cog-apps-web created.');
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.appClients)[0]).toMatchObject({
      clientName: 'lc-cog-apps-m2m',
      generateSecret: true,
      explicitAuthFlows: ['ALLOW_REFRESH_TOKEN_AUTH'],
      allowedOAuthFlows: ['client_credentials'],
      allowedOAuthScopes: ['https://api.example.com/read'],
    });
  });

  it('should point to creating a resource server when the pool has none', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreate({ [applicationsApiUrls.resourceServers]: { body: { resourceServers: [] } } });
    renderApp(CREATE_PAGE);

    // Act
    await user.click(await screen.findByRole('radio', { name: /Machine-to-machine/ }));

    // Assert
    expect(await screen.findByRole('link', { name: 'Create resource server' })).toHaveAttribute(
      'href',
      `${POOL_PAGE}/applications/resource-servers/create`,
    );
  });

  it('should not send a plain HTTP return URL or a token expiration out of range', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreate();
    renderApp(CREATE_PAGE);
    await user.type(await screen.findByLabelText('App client name'), 'web');
    await user.type(screen.getByLabelText('Return URL'), 'http://example.com/callback');
    await user.click(screen.getByRole('button', { name: /Advanced app client settings/ }));
    const accessToken = screen.getByRole('spinbutton', { name: /Access token expiration/ });
    await user.clear(accessToken);
    await user.type(accessToken, '2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create app client' }));

    // Assert
    expect(
      screen.getByText('Use HTTPS. HTTP is allowed only for localhost, 127.0.0.1 and [::1].'),
    ).toBeVisible();
    expect(screen.getAllByText('Between 5 minutes and 1 day.').length).toBeGreaterThan(0);
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.appClients)).toHaveLength(0);
  });
});

describe('AppClientDetailPage', () => {
  function mockDetail(routes: Routes = {}) {
    return mockPool({
      [applicationsApiUrls.appClient()]: { body: { appClient: webClient } },
      [applicationsApiUrls.clientSecrets()]: {
        body: {
          clientSecrets: [
            { clientSecretId: `${TEST_CLIENT_ID}--1`, createDate: '2026-11-20T10:00:00.000Z' },
          ],
        },
      },
      ...routes,
    });
  }

  it('should show the login page of the emulator and link to the quick setup guide', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetail({
      [cognitoApiUrls.userPool()]: {
        body: { userPool: createUserPoolDetail({ domain: 'orders' }) },
      },
    });
    renderApp(DETAIL_PAGE);

    // Act
    expect(await screen.findByText(/\/orders\/login\?client_id=webclient123/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'View quick setup guide' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: /^Set up your application: / }),
    ).toBeVisible();
  });

  it('should show the client name in the breadcrumbs once loaded', async () => {
    // Arrange
    mockDetail();

    // Act
    renderApp(DETAIL_PAGE);

    // Assert
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    // Cloudscape renders the breadcrumbs twice (one copy measures the width)
    expect(await breadcrumbs.findAllByText('lc-cog-apps-web')).not.toHaveLength(0);
    expect(breadcrumbs.queryAllByText(TEST_CLIENT_ID)).toHaveLength(0);
  });

  it('should show the client information with the console defaults and the login pages', async () => {
    // Arrange
    mockDetail();

    // Act
    renderApp(DETAIL_PAGE);

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'App client: lc-cog-apps-web' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('60 minutes')).toHaveLength(2);
    expect(screen.getByText('30 days')).toBeInTheDocument();
    expect(screen.getByText('3 minutes')).toBeInTheDocument();
    expect(screen.getByText('Choice-based sign-in')).toBeInTheDocument();
    expect(screen.getByText('https://example.com/callback')).toBeInTheDocument();
    expect(screen.getByText('Cognito user pool directory')).toBeInTheDocument();
    expect(screen.getByText('Authorization code grant')).toBeInTheDocument();
  });

  it('should load the client secret only when it is shown', async () => {
    // Arrange
    const user = userEvent.setup();
    const secretUrl = applicationsApiUrls.shownSecret();
    const fetchMock = mockDetail({
      [secretUrl]: { body: { clientSecret: 'websecretvalue' } },
    });
    renderApp(DETAIL_PAGE);
    const showButton = await screen.findByRole('button', { name: 'Show client secret' });
    expect(getRequestBodies(fetchMock, 'GET', secretUrl)).toHaveLength(0);

    // Act
    await user.click(showButton);

    // Assert
    expect(await screen.findByText('websecretvalue')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hide client secret' }));
    expect(screen.queryByText('websecretvalue')).not.toBeInTheDocument();
  });

  it('should say why the client secret could not be loaded', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetail({
      [applicationsApiUrls.shownSecret()]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'The request is not valid.'),
      },
    });
    renderApp(DETAIL_PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Show client secret' }));

    // Assert
    expect(
      await screen.findByText('Failed to load the client secret: The request is not valid.'),
    ).toBeVisible();
  });

  it('should add a second client secret and show its value once', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetail({
      [`POST ${applicationsApiUrls.clientSecrets()}`]: {
        status: 201,
        body: {
          clientSecret: {
            clientSecretId: `${TEST_CLIENT_ID}--2`,
            clientSecretValue: 'newsecretvalue',
            createDate: '2026-11-20T11:00:00.000Z',
          },
        },
      },
    });
    renderApp(DETAIL_PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add client secret' }));

    // Assert
    expect(await screen.findByText('Client secret added')).toBeInTheDocument();
    expect(screen.getByText('newsecretvalue')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.clientSecrets())).toHaveLength(
      1,
    );
  });

  it('should not let the last client secret be deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetail();
    renderApp(DETAIL_PAGE);

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${TEST_CLIENT_ID}--1` }));

    // Assert: the detail page's only Delete button belongs to the secrets table
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('should delete one of two client secrets after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const createDate = '2026-11-20T10:00:00.000Z';
    const secretUrl = `${applicationsApiUrls.clientSecrets()}/${TEST_CLIENT_ID}--1`;
    let secretIds = [`${TEST_CLIENT_ID}--1`, `${TEST_CLIENT_ID}--2`];
    const fetchMock = mockDetail({
      [applicationsApiUrls.clientSecrets()]: () => ({
        body: {
          clientSecrets: secretIds.map((clientSecretId) => ({ clientSecretId, createDate })),
        },
      }),
      [`DELETE ${secretUrl}`]: () => {
        secretIds = secretIds.slice(1);
        return { status: 204 };
      },
    });
    renderApp(DETAIL_PAGE);
    await user.click(await screen.findByRole('radio', { name: `Select ${TEST_CLIENT_ID}--1` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );

    // Assert
    expect(await screen.findByText('Client secret deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', secretUrl)).toHaveLength(1);
  });

  it('should leave out the client secrets of a public client', async () => {
    // Arrange
    mockDetail({
      [applicationsApiUrls.appClient()]: {
        body: { appClient: createAppClientDetail({ hasClientSecret: false }) },
      },
    });

    // Act
    renderApp(DETAIL_PAGE);

    // Assert
    await screen.findByRole('heading', { name: 'App client: lc-cog-apps-web' });
    expect(screen.queryByText('Client secrets')).not.toBeInTheDocument();
  });

  it('should say when the app client does not exist', async () => {
    // Arrange
    mockPool({
      [applicationsApiUrls.appClient()]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'User pool client does not exist.'),
      },
    });

    // Act
    renderApp(DETAIL_PAGE);

    // Assert
    expect(await screen.findByText('App client not found')).toBeInTheDocument();
  });
});

describe('EditAppClientInformationPage', () => {
  it('should save only the changed name, flows and token expiration', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({
      [applicationsApiUrls.appClient()]: { body: { appClient: webClient } },
    });
    renderApp(`${DETAIL_PAGE}/edit/app-client-information`);
    const name = await screen.findByLabelText('App client name');
    await user.clear(name);
    await user.type(name, 'lc-cog-apps-renamed');
    await user.click(screen.getByRole('checkbox', { name: /Sign in with username and password/ }));
    const refreshToken = screen.getByRole('spinbutton', { name: /Refresh token expiration/ });
    fireEvent.change(refreshToken, { target: { value: '7' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('App client lc-cog-apps-renamed updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([
      {
        clientName: 'lc-cog-apps-renamed',
        explicitAuthFlows: [
          'ALLOW_USER_AUTH',
          'ALLOW_USER_SRP_AUTH',
          'ALLOW_USER_PASSWORD_AUTH',
          'ALLOW_REFRESH_TOKEN_AUTH',
        ],
        tokenValidity: { refreshToken: { value: 7, unit: 'days' } },
        loaded: {
          explicitAuthFlows: webClient.explicitAuthFlows,
          tokenValidity: { refreshToken: webClient.tokenValidity.refreshToken },
        },
      },
    ]);
  });

  it('should replace a token expiration that was changed elsewhere on the second save', async () => {
    // Arrange
    const user = userEvent.setup();
    const saveUrl = applicationsApiUrls.appClient();
    const elsewhere = {
      ...webClient,
      tokenValidity: {
        ...webClient.tokenValidity,
        refreshToken: { value: 90, unit: 'minutes' as const },
      },
    };
    const fetchMock = mockPool(
      changedElsewhere({
        read: saveUrl,
        save: `PATCH ${saveUrl}`,
        before: { appClient: webClient },
        after: { appClient: elsewhere },
        saved: { body: { appClient: webClient } },
      }),
    );
    renderApp(`${DETAIL_PAGE}/edit/app-client-information`);
    const refreshToken = await screen.findByRole('spinbutton', {
      name: /Refresh token expiration/,
    });
    fireEvent.change(refreshToken, { target: { value: '7' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/A token expiration changed since/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`App client ${webClient.clientName} updated.`);
    const tokenValidity = { refreshToken: { value: 7, unit: 'days' } };
    expect(getRequestBodies(fetchMock, 'PATCH', saveUrl)).toEqual(
      [webClient, elsewhere].map((opened) => ({
        tokenValidity,
        loaded: { tokenValidity: { refreshToken: opened.tokenValidity.refreshToken } },
      })),
    );
  });

  it('should send nothing when the user changed nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({
      [applicationsApiUrls.appClient()]: { body: { appClient: webClient } },
    });
    renderApp(`${DETAIL_PAGE}/edit/app-client-information`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { name: 'App client: lc-cog-apps-web' });
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([]);
  });

  it('should show the older flows of a client and refuse a mix with the others', async () => {
    // Arrange
    const user = userEvent.setup();
    const appClient = createAppClientDetail({ explicitAuthFlows: ['ADMIN_NO_SRP_AUTH'] });
    const fetchMock = mockPool({
      [applicationsApiUrls.appClient()]: { body: { appClient } },
    });
    renderApp(`${DETAIL_PAGE}/edit/app-client-information`);
    expect(await screen.findByRole('checkbox', { name: /ADMIN_NO_SRP_AUTH/ })).toBeChecked();
    await user.click(screen.getByRole('checkbox', { name: /Sign in with username and password/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      screen.getByText(
        "Older flows can't be combined with the others. Clear ADMIN_NO_SRP_AUTH first.",
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([]);
  });

  it('should keep the older flows of a client when only its name changes', async () => {
    // Arrange
    const user = userEvent.setup();
    const appClient = createAppClientDetail({ explicitAuthFlows: ['ADMIN_NO_SRP_AUTH'] });
    const fetchMock = mockPool({
      [applicationsApiUrls.appClient()]: { body: { appClient } },
    });
    renderApp(`${DETAIL_PAGE}/edit/app-client-information`);
    await user.type(await screen.findByLabelText('App client name'), '-2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('App client lc-cog-apps-web-2 updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([
      { clientName: 'lc-cog-apps-web-2' },
    ]);
  });

  it('should show a refused save above the buttons and keep the typed name', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'Unsupported configuration of auth flows.';
    mockPool({
      [applicationsApiUrls.appClient()]: { body: { appClient: webClient } },
      [`PATCH ${applicationsApiUrls.appClient()}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', message),
      },
    });
    renderApp(`${DETAIL_PAGE}/edit/app-client-information`);
    await user.type(await screen.findByLabelText('App client name'), '-2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('App client name')).toHaveValue('lc-cog-apps-web-2');
  });
});

describe('EditAttributePermissionsPage', () => {
  const EDIT_PAGE = `${DETAIL_PAGE}/edit/attribute-permissions`;
  const pool = createUserPoolDetail();
  const [, email] = pool.schemaAttributes;
  const attribute = (name: string) => ({ ...email!, name, required: false });
  const attributePool = createUserPoolDetail({
    schemaAttributes: [
      ...pool.schemaAttributes,
      attribute('custom:team'),
      attribute('birthdate'),
      attribute('email_verified'),
      { ...attribute('custom:fixed'), mutable: false },
      { ...attribute('dev:internal'), developerOnly: true },
    ],
  });

  function mockPermissions(appClient = webClient, routes: Routes = {}) {
    return mockPool({
      [cognitoApiUrls.userPool()]: { body: { userPool: attributePool } },
      [applicationsApiUrls.appClient()]: { body: { appClient } },
      [`PATCH ${applicationsApiUrls.appClient()}`]: { body: { appClient } },
      ...routes,
    });
  }

  it('should show a client without lists as one that has access to everything', async () => {
    mockPermissions();

    renderApp(DETAIL_PAGE);

    const table = await screen.findByRole('table', {
      name: 'Attribute read and write permissions',
    });
    await within(table).findByText('custom:team');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      'birthdateYesYes',
      'emailYesYes',
      'email_verifiedYesNo',
      'custom:fixedYesNo',
      'custom:teamYesYes',
    ]);
  });

  it('should save only the list that changed, with the list that the page showed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPermissions();
    renderApp(EDIT_PAGE);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Write custom:team' }));
    expect(screen.getByRole('checkbox', { name: 'Write email' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Write email_verified' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Write custom:fixed' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Attribute permissions of lc-cog-apps-web updated.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([
      {
        writeAttributes: ['birthdate', 'email'],
        loaded: { writeAttributes: ['birthdate', 'email', 'custom:team'] },
      },
    ]);
  });

  it('should send nothing when the user changed nothing', async () => {
    const user = userEvent.setup();
    // Without the required email in the list, which only another tool can save
    const fetchMock = mockPermissions(createAppClientDetail({ writeAttributes: ['birthdate'] }));
    renderApp(EDIT_PAGE);

    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    await screen.findByRole('heading', { name: 'App client: lc-cog-apps-web' });
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([]);
  });

  it('should ask for the required attributes and for one readable attribute', async () => {
    // Arrange
    const user = userEvent.setup();
    const appClient = createAppClientDetail({
      readAttributes: ['email'],
      writeAttributes: ['birthdate'],
    });
    const fetchMock = mockPermissions(appClient);
    renderApp(EDIT_PAGE);

    // Act and assert
    await user.click(await screen.findByRole('checkbox', { name: 'Read email' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      screen.getByText('Choose at least one attribute that the app client can read.'),
    ).toBeVisible();
    await user.click(screen.getByRole('checkbox', { name: 'Read birthdate' }));
    expect(screen.getByText('Required attributes must be writable: email.')).toBeVisible();
    await user.click(screen.getByRole('checkbox', { name: 'Write email' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Attribute permissions of lc-cog-apps-web updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([
      {
        readAttributes: ['birthdate'],
        writeAttributes: ['birthdate', 'email'],
        loaded: { readAttributes: ['email'], writeAttributes: ['birthdate'] },
      },
    ]);
  });

  it('should show a refused save above the buttons', async () => {
    const user = userEvent.setup();
    mockPermissions(webClient, {
      [`PATCH ${applicationsApiUrls.appClient()}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'Invalid write attributes specified.'),
      },
    });
    renderApp(EDIT_PAGE);

    await user.click(await screen.findByRole('checkbox', { name: 'Read birthdate' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Invalid write attributes specified.')).toBeVisible();
    expect(screen.getByRole('checkbox', { name: 'Read birthdate' })).not.toBeChecked();
  });
});

describe('EditLoginPagesPage', () => {
  function mockLoginPages(routes: Routes = {}) {
    return mockPool({
      [applicationsApiUrls.appClient()]: { body: { appClient: webClient } },
      [applicationsApiUrls.identityProviderOptions]: {
        body: { identityProviders: [{ providerName: 'Google', providerType: 'Google' }] },
      },
      [applicationsApiUrls.resourceServers]: { body: { resourceServers: [] } },
      ...routes,
    });
  }

  it('should save the callback URLs, grant types and scopes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockLoginPages();
    renderApp(`${DETAIL_PAGE}/edit/login-pages`);
    const [addCallbackUrl] = await screen.findAllByRole('button', { name: 'Add URL' });
    if (addCallbackUrl) await user.click(addCallbackUrl);
    await user.type(screen.getByLabelText('Callback URL 2'), 'http://localhost:3000');
    await user.click(screen.getByRole('checkbox', { name: /^Implicit grant/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Profile/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Login pages of lc-cog-apps-web updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([
      {
        callbackUrls: ['https://example.com/callback', 'http://localhost:3000'],
        allowedOAuthFlows: ['code', 'implicit'],
        allowedOAuthScopes: ['openid', 'email', 'phone', 'profile'],
        loaded: {
          callbackUrls: ['https://example.com/callback'],
          allowedOAuthFlows: ['code'],
          allowedOAuthScopes: expect.arrayContaining(['email', 'openid', 'phone']),
        },
      },
    ]);
  });

  it('should send nothing when the user changed nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockLoginPages();
    renderApp(`${DETAIL_PAGE}/edit/login-pages`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { name: 'App client: lc-cog-apps-web' });
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([]);
  });

  it('should keep the scopes of a resource server that is gone when another is added', async () => {
    // Arrange
    const user = userEvent.setup();
    const appClient = createAppClientDetail({
      allowedOAuthScopes: ['openid', 'https://gone.example.com/read'],
    });
    const fetchMock = mockLoginPages({
      [applicationsApiUrls.appClient()]: { body: { appClient } },
      [applicationsApiUrls.resourceServers]: {
        body: { resourceServers: [createResourceServer()] },
      },
    });
    renderApp(`${DETAIL_PAGE}/edit/login-pages`);
    await user.click(await screen.findByRole('button', { name: /Custom scopes/ }));
    await user.click(
      await screen.findByRole('option', { name: /https:\/\/api.example.com\/read/ }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Login pages of lc-cog-apps-web updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([
      {
        allowedOAuthScopes: [
          'openid',
          'https://gone.example.com/read',
          'https://api.example.com/read',
        ],
        loaded: {
          allowedOAuthFlows: ['code'],
          allowedOAuthScopes: ['openid', 'https://gone.example.com/read'],
        },
      },
    ]);
  });

  it('should save the grant types with the scopes after they were changed elsewhere', async () => {
    // Arrange: a scope is added, while OAuth is turned off elsewhere
    const user = userEvent.setup();
    const appClient = createAppClientDetail({ allowedOAuthScopes: ['openid'] });
    const withoutOAuth = { ...appClient, allowedOAuthFlows: [], allowedOAuthScopes: [] };
    const saveUrl = applicationsApiUrls.appClient();
    const fetchMock = mockLoginPages(
      changedElsewhere({
        read: saveUrl,
        save: `PATCH ${saveUrl}`,
        before: { appClient },
        after: { appClient: withoutOAuth },
        saved: { body: { appClient } },
      }),
    );
    renderApp(`${DETAIL_PAGE}/edit/login-pages`);
    await user.click(await screen.findByRole('checkbox', { name: /^Profile/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/The grant types or scopes changed since/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Login pages of lc-cog-apps-web updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', saveUrl)).toEqual([
      {
        allowedOAuthScopes: ['openid', 'profile'],
        loaded: { allowedOAuthFlows: ['code'], allowedOAuthScopes: ['openid'] },
      },
      {
        allowedOAuthFlows: ['code'],
        allowedOAuthScopes: ['openid', 'profile'],
        loaded: { allowedOAuthFlows: [], allowedOAuthScopes: [] },
      },
    ]);
  });

  it('should save another change next to stored settings that the form would refuse', async () => {
    // Arrange
    const user = userEvent.setup();
    const appClient = createAppClientDetail({
      callbackUrls: ['http://intranet/callback'],
      allowedOAuthScopes: ['email'],
    });
    const fetchMock = mockLoginPages({
      [applicationsApiUrls.appClient()]: { body: { appClient } },
    });
    renderApp(`${DETAIL_PAGE}/edit/login-pages`);

    // Act
    const addUrlButtons = await screen.findAllByRole('button', { name: 'Add URL' });
    await user.click(addUrlButtons[1] as HTMLElement);
    await user.type(
      screen.getByRole('textbox', { name: 'Sign-out URL 1' }),
      'https://example.com/bye',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Login pages of lc-cog-apps-web updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toEqual([
      { logoutUrls: ['https://example.com/bye'], loaded: { logoutUrls: [] } },
    ]);
  });

  it('should refuse client credentials together with the code grant', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockLoginPages();
    renderApp(`${DETAIL_PAGE}/edit/login-pages`);
    await user.click(await screen.findByRole('checkbox', { name: /^Client credentials/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      screen.getByText(
        "Client credentials can't be combined with the authorization code or implicit grant.",
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toHaveLength(0);
  });

  it('should name the remove button of a selected identity provider', async () => {
    // Arrange
    mockLoginPages();

    // Act
    renderApp(`${DETAIL_PAGE}/edit/login-pages`);

    // Assert
    expect(
      await screen.findByRole('button', { name: 'Remove Cognito user pool directory' }),
    ).toBeInTheDocument();
  });

  it('should ask for a callback URL when the code grant has none', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockLoginPages();
    renderApp(`${DETAIL_PAGE}/edit/login-pages`);
    await user.click(await screen.findByRole('button', { name: 'Remove' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      screen.getByText('Add a callback URL for the authorization code or implicit grant.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', applicationsApiUrls.appClient())).toHaveLength(0);
  });
});
