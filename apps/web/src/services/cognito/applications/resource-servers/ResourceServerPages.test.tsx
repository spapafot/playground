import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import {
  applicationsApiUrls,
  createResourceServer,
  TEST_IDENTIFIER,
} from '../applications-test-data';

const LIST_PAGE = `/cognito/user-pools/${TEST_POOL_ID}/applications/resource-servers`;
const EDIT_PAGE = `${LIST_PAGE}/${encodeURIComponent(TEST_IDENTIFIER)}/edit`;
const server = createResourceServer();

type Routes = Parameters<typeof mockApi>[0];

function mockPool(routes: Routes = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [applicationsApiUrls.resourceServers]: { body: { resourceServers: [server] } },
    ...routes,
  });
}

describe('ResourceServerListPage', () => {
  it('should list each resource server with its custom scopes', async () => {
    // Arrange
    mockPool();

    // Act
    renderApp(LIST_PAGE);

    // Assert
    expect(await screen.findByText('lc-cog-apps-api')).toBeInTheDocument();
    expect(screen.getByText(TEST_IDENTIFIER)).toBeInTheDocument();
    expect(screen.getByText('read, write')).toBeInTheDocument();
  });

  it('should link Edit to the selected server with its identifier encoded', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPool();
    renderApp(LIST_PAGE);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select lc-cog-apps-api' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'Edit resource servers' })).toHaveAttribute(
      'href',
      EDIT_PAGE,
    );
  });

  it('should show the empty state without resource servers', async () => {
    // Arrange
    mockPool({ [applicationsApiUrls.resourceServers]: { body: { resourceServers: [] } } });

    // Act
    renderApp(LIST_PAGE);

    // Assert
    expect(await screen.findByText('No resource servers')).toBeInTheDocument();
  });

  it('should delete the selected resource server after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockPool({
      [applicationsApiUrls.resourceServers]: () => ({
        body: { resourceServers: isDeleted ? [] : [server] },
      }),
      [`DELETE ${applicationsApiUrls.resourceServer()}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(LIST_PAGE);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-cog-apps-api' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete resource server lc-cog-apps-api?',
    });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Resource server lc-cog-apps-api deleted.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'DELETE', applicationsApiUrls.resourceServer()),
    ).toHaveLength(1);
  });
});

describe('CreateResourceServerPage', () => {
  it('should create the server with its custom scopes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({
      [`POST ${applicationsApiUrls.resourceServers}`]: {
        status: 201,
        body: { resourceServer: server },
      },
    });
    renderApp(`${LIST_PAGE}/create`);
    await user.type(await screen.findByLabelText('Resource server name'), 'lc-cog-apps-api');
    await user.type(screen.getByLabelText('Resource server identifier'), TEST_IDENTIFIER);
    await user.click(screen.getByRole('button', { name: 'Add custom scope' }));
    await user.type(screen.getByLabelText('Scope name 1'), 'read');
    await user.type(screen.getByLabelText('Description 1'), 'Read');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create resource server' }));

    // Assert
    expect(await screen.findByText('Resource server lc-cog-apps-api created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.resourceServers)).toEqual([
      {
        identifier: TEST_IDENTIFIER,
        name: 'lc-cog-apps-api',
        scopes: [{ scopeName: 'read', scopeDescription: 'Read' }],
      },
    ]);
  });

  it('should not send a scope name with a slash or without a description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool();
    renderApp(`${LIST_PAGE}/create`);
    await user.type(await screen.findByLabelText('Resource server name'), 'api');
    await user.type(screen.getByLabelText('Resource server identifier'), 'api');
    await user.click(screen.getByRole('button', { name: 'Add custom scope' }));
    await user.type(screen.getByLabelText('Scope name 1'), 'a/b');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create resource server' }));

    // Assert
    expect(
      screen.getByText('Use printable characters without spaces, quotation marks or slashes.'),
    ).toBeVisible();
    expect(screen.getByText('Enter a description.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', applicationsApiUrls.resourceServers)).toHaveLength(
      0,
    );
  });

  it('should show a taken identifier under its field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPool({
      [`POST ${applicationsApiUrls.resourceServers}`]: {
        status: 400,
        body: errorBody(
          'InvalidParameterException',
          `api already exists in user pool ${TEST_POOL_ID}.`,
        ),
      },
    });
    renderApp(`${LIST_PAGE}/create`);
    await user.type(await screen.findByLabelText('Resource server name'), 'api');
    await user.type(screen.getByLabelText('Resource server identifier'), 'api');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create resource server' }));

    // Assert
    expect(
      await screen.findByText(`api already exists in user pool ${TEST_POOL_ID}.`),
    ).toBeVisible();
  });
});

describe('EditResourceServerPage', () => {
  it('should keep the identifier read-only and save the changed name and scopes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({
      [applicationsApiUrls.resourceServer()]: { body: { resourceServer: server } },
    });
    renderApp(EDIT_PAGE);
    const name = await screen.findByLabelText('Resource server name');
    expect(screen.getByLabelText('Resource server identifier')).toHaveAttribute('readonly');
    await user.clear(name);
    await user.type(name, 'lc-cog-apps-api-2');
    const [, removeWrite] = screen.getAllByRole('button', { name: /Remove/ });
    if (removeWrite) await user.click(removeWrite);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Resource server lc-cog-apps-api-2 updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', applicationsApiUrls.resourceServer())).toEqual([
      {
        name: 'lc-cog-apps-api-2',
        scopes: [{ scopeName: 'read', scopeDescription: 'Read' }],
        loadedScopes: server.scopes,
      },
    ]);
  });

  it('should leave out the scopes when only the name changes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({
      [applicationsApiUrls.resourceServer()]: { body: { resourceServer: server } },
    });
    renderApp(EDIT_PAGE);
    await user.type(await screen.findByLabelText('Resource server name'), '-2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Resource server lc-cog-apps-api-2 updated.');
    expect(getRequestBodies(fetchMock, 'PUT', applicationsApiUrls.resourceServer())).toEqual([
      { name: 'lc-cog-apps-api-2' },
    ]);
  });

  it('should send nothing when the user changed nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPool({
      [applicationsApiUrls.resourceServer()]: { body: { resourceServer: server } },
    });
    renderApp(EDIT_PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { name: /^Resource servers/, level: 1 });
    expect(getRequestBodies(fetchMock, 'PUT', applicationsApiUrls.resourceServer())).toEqual([]);
  });

  it('should say when the resource server does not exist', async () => {
    // Arrange
    mockPool({
      [applicationsApiUrls.resourceServer()]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'It does not exist.'),
      },
    });

    // Act
    renderApp(EDIT_PAGE);

    // Assert
    expect(await screen.findByText('Resource server not found')).toBeInTheDocument();
  });
});
